"""Check case identities, retained evidence, and the validation sample before expansion."""

import argparse
import json
from collections import Counter
from pathlib import Path

from collect_metadata import digest, key, roster, rows, selection, write

TEN = set(
    [
        "samtools",
        "bcftools",
        "fasttree",
        "cutadapt",
        "fastp",
        "famsa",
        "yacrd",
        "pyrodigal",
        "minced",
        "any2fasta",
    ]
)


def verify_builds(census, run, site):
    base = census / "refresh-20261223"
    builds = json.loads((run / "evidence/installed-builds.json").read_bytes())
    current = {p["project"]: p for p in json.loads((site / "december.json").read_bytes())}
    assert len(builds) == 70 and set(builds) == set(current)
    counts = Counter()
    for name, meta in builds.items():
        dest = base / "run-38451803" / name
        source = json.loads((dest / "record.json").read_bytes())
        record = current[name]
        assert name == source["project"] == meta["name"] and meta["commandOwned"]
        assert source["artifact"] == meta["sha256"] == record["artifact"]
        assert all(record[k] == meta[k] for k in ("version", "build"))
        assert record["command"] == meta["primary"]
        assert source["plan"] == digest((base / "plan.json").read_bytes())
        assert source["script"] == digest((base / "probe.py").read_bytes())
        attempts = [(dest, source)]
        if name in TEN:
            check = run / "evidence/run-38457525" / name
            attempts.append((check, json.loads((check / "record.json").read_bytes())))
        for folder, attempt in attempts:
            assert all(
                attempt[k] == source[k] == record[k]
                for k in ("artifact", "lock", "binary", "script", "plan", "project")
            )
            for p, q in zip(attempt["probes"], record["probes"], strict=True):
                assert p["command"][0] == meta["primary"]
                assert p["probe"] == q["probe"] and p["exit"] == q["exit"]
                streams = []
                for i, stream in enumerate(["stdout", "stderr"]):
                    data = (folder / (p["probe"] + "." + stream)).read_bytes()
                    assert digest(data) == p[stream + "_sha256"] == q[stream + "_sha256"]
                    assert len(data) == p["sizes"][i] == q["sizes"][i]
                    streams.append(data)
                text = b"\n".join(streams)
                expected = "ERROR" if b"Read-only file system" in text else p["status"]
                assert expected == q["status"]
                if expected == "OBSERVED":
                    assert (meta["version"].encode() in text) == q["version_string"]
                counts["repeat" if folder != dest else expected] += 1
    assert counts == {"OBSERVED": 255, "UNTESTABLE": 3, "ERROR": 6, "repeat": 38}
    return dict(counts=counts, builds=len(builds), streams=528, repeatStreams=76)


def validate(census, run, site, stage):
    records, candidates, frame, pilot = roster(census, site)
    sample = json.loads((run / "analysis/validation100.json").read_bytes())
    assert sample == json.loads(json.dumps(selection(census, site)))
    assert not set(p["package"] for p in sample).intersection(pilot)
    old = {p["repo_id"]: p for p in rows(census / "refresh-20261223/census/documentation.csv")}
    cache = run / "evidence/metadata"
    status = json.loads((run / f"validation/{stage}-metadata.json").read_bytes())
    names = {
        "pilot": ["pilot-" + k for k in pilot],
        "validation": [p["package"] for p in sample],
        "population": list(candidates),
    }[stage]
    counts = Counter()
    seen = set()
    errors = []
    for name in names:
        record = records[name]
        if stage != "pilot":
            assert frame[name]["package"] == candidates[name]["package"]
        if not record["id"]:
            counts["unmapped"] += 1
            continue
        k = key(record)
        if k not in status:
            counts["unsupportedRevision"] += 1
            continue
        if k in seen:
            counts["shared"] += 1
            continue
        seen.add(k)
        tree = cache / (k + ".json")
        if tree.exists():
            node = json.loads(tree.read_bytes())
            assert node["id"] == record["id"] and node["object"]["oid"] == record["sha"]
            assert node["url"].lower() == record["repository"].lower()
            counts["verifiedTrees"] += 1
        elif record["repository"].startswith("https://github.com/"):
            errors.append([name, "tree"])
        for kind, result in status[k].items():
            state, filename = result
            counts[kind + "_" + state] += 1
            if state != "OBSERVED":
                if state not in {"HTTP_404", "DECODE_ERROR"}:
                    errors.append([name, state])
                continue
            data = json.loads((cache / (k + "-" + filename + ".json")).read_bytes())
            assert "/" + record["sha"] + "/" in data["url"]
            assert (
                digest(data["text"].encode()) == data["sha256"]
                or digest(b"\xef\xbb\xbf" + data["text"].encode()) == data["sha256"]
            )
            if stage != "pilot" and filename == "README.md" and old[record["id"]]["sha256"]:
                assert old[record["id"]]["sha256"] == data["sha256"]
                counts["verifiedPriorHashes"] += 1
    assert len(names) == sum(
        counts[k] for k in ("unmapped", "unsupportedRevision", "shared")
    ) + len(seen)
    if len(errors) > 0.05 * len(names):
        raise RuntimeError(errors[:5])
    return dict(
        stage=stage, units=len(names), uniqueRevisions=len(seen), counts=counts, errors=errors
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    ap = argparse.ArgumentParser()
    ap.add_argument("census", type=Path)
    ap.add_argument("run", type=Path)
    ap.add_argument("stages", nargs="+")
    args = ap.parse_args()
    site = Path(__file__).resolve().parents[1] / "web/src"
    for stage in args.stages:
        result = (
            verify_builds(args.census, args.run, site)
            if stage == "builds"
            else validate(args.census, args.run, site, stage)
        )
        write(args.run / f"validation/check-{stage}.json", result)
        print(result)
