"""Prepare compact directory and redacted, standalone records for the Pages build."""

import argparse
import gzip
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from collect_metadata import rows
from documents import metadata as read_metadata
from documents import witness
from reconcile import MONTHS, SITE, index, table


def load(path):
    return json.loads(path.read_bytes())


def save(path, value, compress=False):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    assert not re.search(
        rb"/Users/|/well/|@happykhan|docs.google.com|matching_july|july_url", raw, re.I
    )
    if compress:
        raw = gzip.compress(raw, mtime=0)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(raw)
    tmp.replace(path)


def main(root, run):
    out = run / "analysis"
    roster = index(out / "dispositions.csv")
    fixed = set(roster)
    facts = load(out / "repositories.json")
    activity = index(root / "activity/packages.csv")
    frame = index(root / "census.csv")
    downloads = index(out / "package-months.csv")
    supplementary = {}
    if (out / "supplement-screen.csv").exists():
        screen = index(out / "supplement-screen.csv")
        assert screen.keys() == frame.keys()
        links = load(out / "supplement-links.json")
        status = load(run / "validation/supplement-metadata.json")
        monthly = index(root / "activity/monthly.csv")
        for name, row in screen.items():
            if row["rule"] != "supplementary match":
                continue
            assert name not in fixed
            a = links[name]
            record = dict(
                id=a["repo_id"], sha=a["commit_link"].split("/")[-1], repository=a["repository"]
            )
            fact, text = read_metadata(record, run / "evidence/metadata", status)
            assert "lines" in fact["documents"]["readme"]
            cmd = frame[name]["executable"]
            line = witness(cmd, text)
            assert line
            supplementary[name] = dict(
                package=name,
                repoId=a["repo_id"],
                cohort="supplement",
                command=cmd,
                commandLine=line,
                eligibility="supplement",
                reason="Genomic term and command syntax outside the fixed analysis",
                mapping="supplementary repository match",
                purpose=row["purpose"],
                scopeSource=row["scopeSource"],
                method=frame[name]["cli_method"],
            )
            if a["repo_id"] in facts:
                assert facts[a["repo_id"]]["revision"] == fact["revision"], name
            facts.setdefault(a["repo_id"], fact)
            activity[name] = a
            downloads[name] = {m: monthly.get(name, {}).get(m, "") for m in MONTHS}
        if supplementary:
            table(out / "supplement-reports.csv", list(supplementary.values()))
            roster.update(supplementary)
    histories = load(SITE / "trends.json")["projects"]
    builds = load(run / "evidence/installed-builds.json")
    inventory = load(run / "evidence/inventory.json")
    assert inventory.keys() == builds.keys()
    launcher = {}
    for name, result in inventory.items():
        assert result["command"] == builds[name]["primary"] and name in result["owners"]
        assert len(result["inventory"]) == builds[name]["environmentPackages"]
        launcher[name] = {
            k: v for k, v in result.items() if k not in ("inventory", "entries", "binary")
        }
        launcher[name]["binCount"] = len(result["entries"])
    save(SITE / "launchers.json", launcher)
    commands = {x["project"]: x for x in load(SITE / "verifiedCommands.json")}
    for name, result in commands.items():
        assert inventory[name]["binary"] == result["binary"]
        raw = load(root / "refresh-20261223/run-38451803" / name / "record.json")
        for p, q in zip(result["probes"], raw["probes"], strict=True):
            assert p["probe"] == q["probe"]
            p["command"] = q["command"]
    study = {x["name"]: x for x in load(SITE / "study.json")["projects"]}
    metadata = load(SITE / "reportMetadata.json")
    lint = {x["package"]: x for x in load(out / "lint.json")}
    engagement = index(root / "activity/stewardship.csv", "repo_id")
    controls = defaultdict(list)
    for c in rows(out / "controls.csv"):
        for k in ("nonzero", "stderrText", "traceback", "matched"):
            c[k] = {"True": True, "False": False, "": None}[c[k]]
        c["exit"] = int(c["exit"]) if c["exit"] else None
        controls[c["package"]].append(c)
    shared = defaultdict(list)
    for name, a in roster.items():
        if a["repoId"]:
            shared[a["repoId"]].append(name)
    directory = []
    reports = {}
    for name in sorted(roster.keys() | histories.keys()):
        assert re.fullmatch(r"[a-z0-9._-]+", name)
        f = frame[name]
        d = roster.get(name, {})
        repo = d.get("repoId")
        factsheet = facts.get(repo)
        a = activity[name] if d else {}
        b = builds.get(name, {})
        history = histories.get(name)
        language = (factsheet or {}).get("language") or ""
        vals = downloads.get(name)
        series = (
            [int(vals[m]) if vals[m] else None for m in MONTHS] if vals else history["downloads"]
        )
        if history and vals:
            assert series == history["downloads"], name
        readme = (factsheet or {}).get("documents", {}).get("readme", {})
        lines = readme.get("lines")
        event = engagement.get(repo)
        if event:
            event = {
                k: event[k]
                for k in (
                    "last_event",
                    "event_date",
                    "event_url",
                    "truncated",
                    "missing_details",
                    "signal",
                    "lifecycle",
                    "evidence_date",
                    "branch_link",
                    "branch_date",
                    "evidence_url",
                )
            }
        if name in lint:
            assert lint[name]["revision"] == history["revision"]
        report = dict(
            package=name,
            release=run.name,
            version=f["version"],
            summary=f["summary"],
            recipe=f["recipe"],
            screen=d or None,
            repository=factsheet,
            shared=shared.get(repo, []),
            activity={
                k: a.get(k)
                for k in ["activity", "last_commit", "commit_link", "github_release", "archived"]
            },
            engagement=event,
            downloads=series,
            months=MONTHS,
            history=history,
            separateRepository=bool(history and repo and history["repoId"] != repo),
            stewardship=study.get(name),
            command=commands.get(name),
            metadata=metadata.get(name),
            build=b or None,
            inventory=inventory.get(name),
            lint=lint.get(name),
            controls=controls.get(name),
        )
        reports[name] = report
        directory.append(
            dict(
                id=name,
                version=f["version"],
                command=b.get("primary") or d.get("command", ""),
                language=language,
                cohort=d.get("cohort", "pilot"),
                eligible=d.get("eligibility", "outside"),
                mapped=bool(repo),
                markers=None if not lines else [k for k, n in lines.items() if n],
                band=a.get("activity", "") if repo else "Unmapped" if d else "Outside",
            )
        )
    assert len(reports) == len(fixed | histories.keys() | supplementary.keys())
    assert len(fixed) == 2298
    summary = dict(
        release=run.name,
        packages=len(fixed),
        repositories=len({roster[k]["repoId"] for k in fixed if roster[k]["repoId"]}),
        eligibility=Counter(roster[k]["eligibility"] for k in fixed),
        supplementary=len(supplementary),
        audit=rows(out / "audit-summary.csv"),
        activity=rows(out / "activity.csv"),
        documents=rows(out / "document-summary.csv"),
        controls=rows(out / "control-summary.csv"),
        lint=list(lint.values()),
    )
    target = SITE.parent / "study-data"
    target.mkdir(exist_ok=True)
    save(target / (run.name + ".json.gz"), reports, True)
    save(SITE / "censusIndex.json", directory)
    save(SITE / "censusSummary.json", summary)
    print(len(reports), summary["eligibility"], (SITE / "censusIndex.json").stat().st_size)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    main(args.root, args.run)
