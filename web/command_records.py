"""Derive the web index and JSON download from the published evidence, offline."""
import collections
import csv
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path

web = Path(__file__).resolve().parent
scale = web / "site/scale"
archive = zipfile.ZipFile(scale / "usability.zip")
for line in archive.read("SHA256SUMS").decode().splitlines():
    digest, name = line.split()
    assert hashlib.sha256(archive.read(name)).hexdigest() == digest


def rows(name):
    with archive.open(name + ".csv") as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream))


def key(row):
    return row["package"], row["artifact"]


builds = {}
for b in rows("builds"):
    assert key(b) not in builds
    builds[key(b)] = dict(b, checks={}, attempts=[], calls={})
eligible = {e["id"] for e in json.loads((web / "src/censusIndex.json").read_text())
            if e["eligible"] == "eligible"}
assert len(eligible) == 1319 and eligible == {k for k, _ in builds}
tested = [b for b in builds.values() if b["installation"] == "PROBED"]
assert len(tested) == 675 and len({b["package"] for b in tested}) == 666
assert len(builds) == 1334 and len(list(rows("pairs"))) == 675
for a in rows("attempts"):
    b = builds[key(a)]
    assert b["installation"] == "PROBED"
    assert all(b[k] == a[k] for k in ("binary", "lock", "version", "scope"))
    b["attempts"].append(a)

criteria = {
    "7": {"longHelp", "shortHelp", "exit", "stdout", "invalid", "stderr", "bare", "version"},
    "8": {"help", "range", "path", "commands", "dependency"},
    "9": {"missing_input", "empty_input", "malformed_input", "wrong_format"},
}
totals = collections.defaultdict(collections.Counter)
sources = collections.defaultdict(dict)
for r in rows("cells"):
    if r["counted"] != "True":
        continue
    fig, label, status = r["figure"], r["criterion"], r["status"]
    totals[fig, label][status] += 1
    if fig == "12" and label in ("E501", "I001", "F401"):
        sources[r["package"]][label] = status
    if label not in criteria.get(fig, ()):
        continue
    b = builds[key(r)]
    values = b["calls"].setdefault(r["slot"], {}) if r["slot"] else b["checks"]
    assert label not in values
    values[label] = status

for r in rows("counts"):
    counts = totals[r["figure"], r["criterion"]]
    assert counts["YES"] == int(r["numerator"] or 0)
    assert counts["YES"] + counts["NO"] == int(r["assessed"])
    assert sum(counts.values()) == int(r["scope"])

with (scale / "help-markers.csv").open() as f:
    markers = {key(r): r for r in csv.DictReader(f)}
for b in tested:
    checks = b["checks"]
    original = {}
    for a in b["attempts"]:
        if a["phase"] in ("original", "runtime14"):
            assert a["scenario"] not in original
            original[a["scenario"]] = a
    m = markers.pop(key(b), None)
    assert ("help" in original) == (m is not None)
    if m is not None:
        assert m["recordSHA"] == original["help"]["recordSHA"]
        for field, value in m.items():
            if field in ("package", "artifact", "recordSHA", "status", "deprecation"):
                continue
            checks[field] = {"True": "YES", "False": "NO", "": m["status"]}[value]
    if b["language"] == "Python":
        for metric, scenario in (("warning", "help"), ("exception", "invalid"), ("bareTrace", "noargs")):
            a = original.get(scenario)
            status = a["status"] if a else "NOT_RUN"
            if status == "OBSERVED":
                flag = m["deprecation"] if scenario == "help" else a["traceback"]
                status = {"True": "NO", "False": "YES"}[flag]
            checks[metric] = status
assert not markers
assert sum(b["checks"].get("example_heading") == "YES" for b in tested) == 52
assert sum(b["checks"].get("example_heading") in ("YES", "NO") for b in tested) == 558
for field, yes, measured in (("warning", 294, 298), ("exception", 293, 295), ("bareTrace", 11, 12)):
    statuses = collections.Counter(b["checks"].get(field) for b in tested)
    assert (statuses["YES"], statuses["YES"] + statuses["NO"]) == (yes, measured)
assert sum(len(b["calls"]) for b in tested) == 605
assert sum(b["checks"]["missing_input"] in ("YES", "NO") for b in tested) == 17
assert sum(s["E501"] in ("YES", "NO") for s in sources.values()) == 88

# Keep raw streams private. Ship the recorded hashes, statuses and build identities.
json.dump(dict(builds=list(builds.values()), sources=sources, controls=list(rows("figure9"))),
          sys.stdout, separators=(",", ":"))
