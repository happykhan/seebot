"""Audit response: re-screen all channel names with the same supplementary rule."""

import argparse
import gzip
import json
import re
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from collect_metadata import digest, get_docs, graph, key, write
from documents import witness
from reconcile import index, table

GENOMIC = re.compile(
    r"\b(?:genom(?:e|es|ic|ics)|(?:meta|pan)genom\w*|DNA|nucleotide sequences?|"
    r"chromosomes?|genotyp\w+|haplotyp\w*|SNPs?|VCF|BAM|SAM files?|FASTQ|"
    r"DNA[- ]seq|structural variants?|variant calling|sequencing reads?|"
    r"genetic variants?|whole[- ]genome|de novo assembl\w*|genetic variation)\b",
    re.I,
)
AMBIGUOUS = re.compile(
    r"\b(?:m?RNA\w*|single[- ]cell|transcript\w*|peptides?|proteomics|"
    r"proteins?|expression profiling|metabol\w*|libraries|plugin|plug-in|GUI)\b",
    re.I,
)


def main(root, run):
    sys.path.insert(0, str((root / "activity").resolve()))
    import collect
    from analyse import activity

    out = run / "analysis"
    cache = run / "evidence/metadata"
    collect.RAW = run / "evidence"
    frozen = index(root / "census.csv")
    existing = index(out / "dispositions.csv")
    with gzip.open(root / "raw/channel.json") as stream:
        channel = json.load(stream)["packages"]
    links = {}
    for name, r in frozen.items():
        if name in existing or r["cli_method"] in ("missing recipe", "no linked invocation"):
            continue
        src = channel[name].get("source_url")
        source = collect.github(src[0] if isinstance(src, list) and src else src)
        home = r["github"] or collect.github(r["homepage"])
        links[name] = (home or source, source)
    assert len(links) == 3377
    prior = json.loads((root / "activity/raw/github.json").read_bytes())
    path = run / "evidence/supplement-github.json"
    extra = json.loads(path.read_bytes()) if path.exists() else {}
    names = sorted({n for pair in links.values() for n in pair if n} - prior.keys() - extra.keys())
    for start in range(0, len(names), 16):
        collect.save_batch(names[start : start + 16], 8, extra, "supplement-github")
    meta = prior | extra
    assignments = {}
    valid = {}
    for name, (home, src) in links.items():
        node = meta.get(home, {})
        if src and home != src and node.get("id") != meta[src].get("id"):
            node = {}
        a = activity(node)
        assignments[name] = a
        if a["repo_id"] and re.fullmatch("[a-f0-9]{40}", a["commit_link"].split("/")[-1]):
            record = dict(
                id=a["repo_id"], repository=a["repository"], sha=a["commit_link"].split("/")[-1]
            )
            valid[key(record)] = record
    todo = [r for k, r in valid.items() if not (cache / (k + ".json")).exists()]
    for start in range(0, len(todo), 12):
        graph(todo[start : start + 12], cache)
    verified = {k: r for k, r in valid.items() if (cache / (k + ".json")).exists()}
    assert len(valid) - len(verified) < max(1, 0.05 * len(valid))

    def fetch(item):
        k, r = item
        data = json.loads((cache / (k + ".json")).read_bytes())
        assert data["id"] == r["id"] and data["object"]["oid"] == r["sha"]
        assert data["url"].lower() == r["repository"].lower()
        return k, get_docs(r, cache)

    statuses = {}
    for start in range(0, len(verified), 100):
        group = list(verified.items())[start : start + 100]
        with ThreadPoolExecutor(3) as pool:
            batch = dict(pool.map(fetch, group))
        statuses.update(batch)
        write(run / "validation/supplement-metadata.json", statuses)
        if (
            sum(
                v.get("readme", [""])[0] not in ("", "OBSERVED", "HTTP_404", "DECODE_ERROR")
                for v in batch.values()
            )
            > len(group) * 0.05
        ):
            raise RuntimeError("Document retrieval alarm")
    write(out / "supplement-links.json", assignments)
    print(
        len(links),
        len(verified),
        Counter(x.get("readme", ["missing"])[0] for x in statuses.values()),
    )
    decisions = []
    for name, r in frozen.items():
        evidence = GENOMIC.search(r["summary"] or "")
        status = (
            "no explicit genomic summary term" if not evidence else "interface evidence incomplete"
        )
        if name in existing:
            status = "candidate screen"
        elif name in links:
            a = assignments[name]
            record = dict(id=a["repo_id"], sha=a["commit_link"].split("/")[-1])
            k = key(record)
            state, file = statuses.get(k, {}).get("readme", ("", None))
            text = ""
            if state == "OBSERVED":
                doc = json.loads((cache / (k + "-" + file + ".json")).read_bytes())
                text = doc["text"]
                assert (
                    digest(text.encode()) == doc["sha256"]
                    or digest(b"\xef\xbb\xbf" + text.encode()) == doc["sha256"]
                )
            if not evidence and r["decision"] in ("review scope", "review interface"):
                evidence = GENOMIC.search(text[:1500])
                if evidence:
                    status = "interface evidence incomplete"
            if evidence:
                cmd = r["executable"].strip()
                if AMBIGUOUS.search(r["summary"]):
                    status = "mixed purpose or interface"
                elif (
                    cmd
                    and r["cli_method"] in ("entry point", "matched invocation", "reviewed alias")
                    and cmd.lower()
                    not in {
                        "python",
                        "python3",
                        "java",
                        "rscript",
                        "r",
                        "perl",
                        "cat",
                        "sh",
                        "bash",
                        "otool",
                        "ls",
                        "make",
                        "which",
                        "echo",
                        "grep",
                        "test",
                    }
                    and not re.search(
                        r"(?:^|[_.-])(?:config|install|setup|test|helper|download)(?:[_.-]|$)",
                        cmd,
                        re.I,
                    )
                    and witness(cmd, text)
                ):
                    status = "supplementary match"
        decisions.append(
            dict(
                package=name,
                rule=status,
                purpose=evidence[0] if evidence else "",
                scopeSource="summary"
                if GENOMIC.search(r["summary"] or "")
                else "README prefix"
                if evidence
                else "",
            )
        )
    table(out / "supplement-screen.csv", decisions)
    print(Counter(r["rule"] for r in decisions))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("run", type=Path)
    args = p.parse_args()
    main(args.root, args.run)
