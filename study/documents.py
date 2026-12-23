"""Derive scoped text markers and provisional dispositions from the frozen screen."""

import argparse
import json
import re
import tomllib
from collections import Counter

from collect_metadata import key, roster, write
from reconcile import SITE, Path, index, table

TEXT = {
    "installation": r"\binstall(?:ation|ing)?\b|pip\s+install|conda\s+install|cargo\s+install",
    "usage": r"\busage\b|\bexamples?\b|```(?:bash|shell|console|sh)",
    "citation": r"\bcit(?:e|ation)\b|bibtex|doi\.org/",
    "help": r"(?<!\w)--help\b",
    "version": r"(?<!\w)--version\b",
    "expected": r"\b(?:expected|example|sample)\s+(?:results?|outputs?)\b",
    "sourceSetup": r"\bgit clone\b|\b(?:build|install|compile)(?:ing)? from source\b",
    "testCommand": r"\b(?:pytest|ctest|make (?:check|test)|cargo test|python3? -m unittest)\b",
    "docsLink": r"https?://[^\s)]*(?:readthedocs|/docs/|/wiki/|/manual/)",
    "aiTerm": r"\b(?:generative ai|AI[- ](?:generated|assisted)|chatgpt|copilot|"
    r"LLMs?|coding agents?)\b",
}
FILES = {
    "licenseFile": r"(?:licen[cs]e|copying)(?:[.-].*)?",
    "citationFile": r"citation(?:\..*)?",
    "contributionFile": r"contributing(?:\..*)?",
    "securityFile": r"security(?:\..*)?",
    "changeFile": r"(?:changelog|changes|history)(?:\..*)?",
    "agentFile": r"(?:agents|claude|gemini)\.md",
    "maintenanceFile": r"maintenance\.(?:ya?ml|md)",
    "testsDirectory": r"tests?",
    "pythonManifest": r"pyproject\.toml",
    "rustManifest": r"Cargo\.toml",
    "javaManifest": r"pom\.xml|build\.gradle(?:\.kts)?",
    "nativeBuild": r"Makefile|CMakeLists\.txt|meson\.build",
    "perlManifest": r"Makefile\.PL|Build\.PL|cpanfile",
}


def screen(text):
    result = {}
    for name, pattern in TEXT.items():
        hit = re.search(pattern, text, re.I)
        result[name] = text.count("\n", 0, hit.start()) + 1 if hit else 0
    return result


def metadata(record, cache, status):
    k = key(record)
    node = cache / (k + ".json")
    tree = json.loads(node.read_bytes()) if node.exists() else {}
    marks = None
    if tree:
        assert tree["id"] == record["id"] and tree["object"]["oid"] == record["sha"]
        entries = tree["object"]["tree"]["entries"]
        marks = {
            label: next(
                (
                    x["name"]
                    for x in entries
                    if x["type"] == ("tree" if label == "testsDirectory" else "blob")
                    and re.fullmatch(pattern, x["name"], re.I)
                ),
                None,
            )
            for label, pattern in FILES.items()
        }
    facts = dict(
        repoId=record["id"],
        repository=record["repository"],
        revision=record["sha"],
        language=(tree.get("primaryLanguage") or {}).get("name"),
        treeRetrieved=tree.get("retrieved"),
        files=marks,
        documents={},
        python=None,
    )
    readme = ""
    for kind in ("readme", "contrib", "python"):
        fallback = "NO_ROOT_MATCH" if tree else "NOT_RUN" if record["sha"] else "UNKNOWN_REVISION"
        if record["sha"] and not re.fullmatch("[a-f0-9]{40}", record["sha"]):
            fallback = "UNSUPPORTED_REVISION"
        state, filename = status.get(k, {}).get(kind, (fallback, None))
        entry = dict(status=state, path=filename)
        facts["documents"][kind] = entry
        if state != "OBSERVED":
            continue
        data = json.loads((cache / (k + "-" + filename + ".json")).read_bytes())
        assert data["status"] == state
        entry.update({f: data[f] for f in ["retrieved", "url", "sha256"]})
        text = data["text"]
        if not text.strip():
            entry["status"] = "EMPTY"
        elif re.match(r"^\s*(?:<!doctype html|<html)", text, re.I):
            entry["status"] = "UNVERIFIED_CONTENT"
        elif kind == "readme":
            entry["lines"] = screen(text)
            readme = text
        elif kind == "contrib":
            entry["aiTerm"] = screen(text)["aiTerm"]
        else:
            try:
                raw = tomllib.loads(text)
            except tomllib.TOMLDecodeError:
                entry["status"] = "PARSE_ERROR"
                continue
            project = raw.get("project") or {}
            if not isinstance(project, dict):
                entry["status"] = "INVALID_TABLE"
                continue
            facts["python"] = dict(
                projectTable="project" in raw,
                requiresPython="requires-python" in project,
                runtime="dependencies" in project,
                optional="optional-dependencies" in project,
                scripts="scripts" in project,
                groups="dependency-groups" in raw,
                buildSystem="build-system" in raw,
                ruff="ruff" in (raw.get("tool") or {}),
            )
    return facts, readme


def witness(cmd, text):
    """A command at the start of a usage line; exclude installers, prose and markup."""
    if not cmd or cmd.lower() in {
        "luigi",
        "snakemake",
        "nextflow",
        "python",
        "python3",
        "java",
        "perl",
        "rscript",
    }:
        return None
    pattern = re.compile(
        r"^[ \t]*(?:(?:[>$%]|usage:|Usage:)[ \t]+)?`?(?:\./|bin/)?"
        + re.escape(cmd)
        + r"[ \t]+(?:--?[A-Za-z0-9]|\[(?![![])[\w<-]|<[A-Z_a-z][\w.-]*>(?!\s*</)|[\w./-]+\.\w+\b)",
        re.M,
    )
    for m in pattern.finditer(text):
        tail = text[m.start() :].split("\n", 1)[0]
        if not re.search(
            r"!\[|\]\(|<[/!]?(?:img|div|br|a|svg|span|p|h\d|b|strong|code)\b", tail, re.I
        ):
            return 1 + text.count("\n", 0, m.start())
    return None


def classify(r, a, text, build=None):
    cmd = r["executable"].strip()
    owned = bool(build and build["commandOwned"] and build["name"] == r["package"])
    if owned:
        cmd = build["primary"]
    elif cmd in {"otool", "which", "grep", "cat", "sh", "bash", "ls", "make", "echo"}:
        cmd = ""
    direct = r["cli_method"] == "entry point"
    line = witness(cmd, text)
    # A bare presence check cannot show invocation; hold ambiguous evidence for review.
    prior = a["review_basis"]
    corroborated = bool(
        line and r["cli_method"] in ("matched invocation", "reviewed alias") and r["cli_evidence"]
    )
    helper = re.search(
        r"(?:^|[_.-])(?:config|install|setup|test|helper|download)(?:[_.-]|$)", cmd, re.I
    )
    interface = owned or ((direct or corroborated) and not (helper and cmd != r["package"]))
    mixed = re.search(
        r"\b(?:genom\w*|DNA|variants?|chromosomes?|SNPs?|metagenom\w*)\b", r["summary"], re.I
    )
    if not r["summary_hit"] or not r["summary"] or (r["adjacent_scope"] and not mixed):
        result = "unresolved", "Genomic scope needs review"
    elif not interface:
        result = "unresolved", "Insufficient corroboration for a package-supplied command"
    elif owned:
        result = "eligible", "Genomic summary and verified executable in a sampled build"
    elif direct:
        result = "eligible", "Genomic summary and declared command entry"
    else:
        result = (
            "eligible",
            "Genomic summary, recipe evidence and candidate command pattern in README",
        )
    return dict(
        eligibility=result[0],
        reason=result[1],
        command=cmd,
        commandLine=line,
        previousReview=prior,
        method=r["cli_method"],
        purpose=r["summary_hit"],
    )


def summarize(facts):
    result = []
    for label in [*TEXT, *FILES]:
        counts = Counter()
        for f in facts.values():
            if label in TEXT:
                doc = f["documents"]["readme"]
                if "lines" not in doc:
                    counts[doc["status"]] += 1
                    continue
                value = doc["lines"][label]
            else:
                if f["files"] is None:
                    counts["NO_TREE"] += 1
                    continue
                value = f["files"][label]
            counts["yes" if value else "no"] += 1
        yes, no = counts.pop("yes", 0), counts.pop("no", 0)
        unknown = sum(counts.values())
        n = len(facts)
        assert yes + no + unknown == n
        result.append(
            dict(
                item=label,
                yes=yes,
                no=no,
                unresolved=unknown,
                assessed=yes + no,
                total=n,
                lower=yes / n,
                upper=(yes + unknown) / n,
                reasons=json.dumps(counts, sort_keys=True),
            )
        )
    return result


def main(root, run):
    records, candidates, frame, _ = roster(root, SITE)
    cache = run / "evidence/metadata"
    status = json.loads((run / "validation/population-metadata.json").read_bytes())
    out = run / "analysis"
    builds = json.loads((run / "evidence/installed-builds.json").read_bytes())
    docs = {}
    dispositions = []
    for name, a in sorted(candidates.items()):
        r = frame[name]
        text = ""
        if a["repo_id"]:
            fact, text = metadata(records[name], cache, status)
            assert docs.setdefault(a["repo_id"], fact) == fact
        dispositions.append(
            dict(
                package=name,
                cohort=a["cohort"],
                version=r["version"],
                repoId=a["repo_id"],
                mapping=a["link_basis"],
                recipe=r["recipe"],
                **classify(r, a, text, builds.get(name)),
            )
        )
    assert len(docs) == 2078 and len(dispositions) == 2298
    write(out / "repositories.json", docs)
    table(out / "document-summary.csv", summarize(docs))
    table(out / "dispositions.csv", dispositions)
    ledger = index(out / "screening.csv")
    for row in ledger.values():
        row.update(
            eligibility="ineligible" if row["cohort"] == "adjacent" else "unresolved",
            reason="Adjacent scope" if row["cohort"] == "adjacent" else row["screen"],
        )
    for r in dispositions:
        ledger[r["package"]].update(eligibility=r["eligibility"], reason=r["reason"])
    table(out / "frame-review.csv", list(ledger.values()))
    print(Counter((r["cohort"], r["eligibility"]) for r in dispositions))
    print(Counter(f["documents"]["readme"]["status"] for f in docs.values()))
    print(Counter(f["documents"]["python"]["status"] for f in docs.values()))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    main(args.root, args.run)
