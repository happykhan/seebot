"""Join frozen CSV observations to the corrected July export, entirely offline."""

import csv
import hashlib
import io
import json
import sys
from pathlib import Path

if not __debug__:
    raise RuntimeError("Validation requires assertions")

web = Path(__file__).resolve().parent
source = Path(sys.argv[1])
hashes = {}


def read(path):
    raw = path.read_bytes()
    hashes[path.name] = hashlib.sha256(raw).hexdigest()
    return raw.decode()


def rows(name):
    return list(csv.DictReader(io.StringIO(read(source / f"{name}.csv"))))


def index(records, key):
    result = {r[key]: r for r in records}
    assert len(result) == len(records)
    return result


snapshot = json.loads(read(web / "public/data/dataset.json"))
assert hashes["dataset.json"] == (source / "snapshot.sha256").read_text().split()[0]
assert snapshot["snapshot_date"] == "2026-07-01"
projects = index(snapshot["projects"], "id")
assert len(projects) == 70
fields = {
    "README": "readme_present",
    "Licence": "licence_file_present",
    "Installation instructions": "installation_instructions_present",
    "Release tag": None,
    "Usage example": "usage_example_present",
    "Citation instructions": "citation_instructions_present",
    "Documentation path": "documentation_path_present",
    "Changelog": "changelog_present",
}
resources = rows("resources")
assert [r["resource"] for r in resources] == list(fields)
matched = index(rows("errors"), "tool")
scenarios = list(next(iter(matched.values())))[2:]
assert len(matched) == 45 and len(scenarios) == 4
common = []
for key, p in projects.items():
    repo = p["repository"]
    found = [
        label
        for label, field in fields.items()
        if (repo["documentation"][field] if field else repo["releases"]["latest_release_tag"])
    ]
    contracts = index(p["contracts"], "check_id")
    results = [contracts[f"CLI-{k}-001"]["status"] for k in scenarios]
    assert (key in matched) == all(s in {"PASS", "FAIL"} for s in results)
    if key in matched:
        assert results == [matched[key][k] for k in scenarios]
    common.append(
        dict(
            id=key,
            name=p["name"],
            found=found,
            results=results,
            column=int(matched[key]["column"]) if key in matched else None,
        )
    )

for r in resources:
    assert int(r["tools"]) == len(common)
    assert int(r["identified"]) == sum(r["resource"] in p["found"] for p in common)

packages = index(rows("python"), "tool")
versions = index(rows("python-versions"), "tool")
commands = index(rows("python-commands"), "tool")
plan = index(rows("python-plan"), "project")
summary = rows("python-conventions")[:8]
evidence = rows("conventions-evidence")
assert len(summary) == 8 and len(evidence) == 210
assert len(packages) == len(versions) == len(commands) == len(plan) == 21
assert set(plan) == {k for k, p in projects.items() if p["primary_language"] == "python"}
python = []
for key, task in plan.items():
    p = projects[key]
    name = p["name"]
    pkg, cmd, ver = packages[name], commands[name], versions[name]
    rev = p["repository"]["snapshot_commit"]
    assert task["revision"] == pkg["revision"] == cmd["revision"] == ver["revision"] == rev
    assert pkg["url"].lower() == f"{p['repository']['url']}/tree/{rev}".lower()
    assert task["snapshot"] == snapshot["snapshot_date"] and task["execution"] == "NOT_RUN"
    assert task["artifact_sha256"] == (p["installation"]["artifact_sha256"] or "")
    assert cmd["installed"] == p["installation"]["version"]
    assert task["executable"] == cmd["command"] == p["primary_executable"]
    assert pkg["constraint"] == cmd["python_constraint"] == ver["constraint"]
    assert pkg["constraint_source"] == ver["source"]
    assert pkg["root_toml"] in {"True", "False"}
    for flag in ("help", "version"):
        probes = [
            v
            for c in p["contracts"]
            if c["check_id"] == f"CLI-{flag.upper()}-001"
            for v in c["probes"]
            if v["command"] == [cmd["command"], "--" + flag]
        ]
        assert len(probes) <= 1
        probe = probes[0] if probes else {}
        assert cmd[flag] == probe.get("status", "NO MATCHING PROBE")
        assert cmd[flag + "_probe"] == probe.get("probe_id", "")
        for stream in ("stdout", "stderr"):
            n = probe.get("observed", {}).get(stream + "_bytes")
            assert cmd[f"{flag}_{stream}"] == ("" if n is None else str(n))
        if flag == "version" and cmd[flag] == "PASS":
            assert probe["observed"]["audited_version_present"]
    # Archived output cannot be authenticated against the July run. Never
    # publish the two marker screens or the exploratory coverage CSV.
    checks = [r for r in evidence if r["project"] == name][:8]
    assert all(r["revision"] == rev for r in checks)
    assert [r["check"] for r in checks] == [r["indicator"] for r in summary]
    python.append(
        dict(id=key, package=pkg, command=cmd, checks=checks, artifact=task["artifact_sha256"])
    )
for r in summary:
    values = [e["result"] for e in evidence if e["check"] == r["indicator"]]
    for state in ("Detected", "No match", "Unknown"):
        assert values.count(state) == int(r[state])
    assert len(values) == 21

display = rows("conventions-display")
for raw, shown in zip(summary, display, strict=True):
    assert raw["indicator"] == shown["check"]
    assert raw[shown["yes_state"]] == shown["yes"] and raw["Unknown"] == shown["unknown"]
    assert int(shown["no"]) + int(shown["yes"]) + int(shown["unknown"]) == 21
lint = rows("python-lint")
details = rows("python-lint-projects")
assert len(index(lint, "rule")) == 14 and len(details) == 21 * 14
for item in lint:
    records = index([r for r in details if r["rule"] == item["rule"]], "project")
    assert set(records) == {p["id"] for p in python}
    for key, record in records.items():
        assert record["revision"] == projects[key]["repository"]["snapshot_commit"]
    observed = [r for r in records.values() if r["coverage"] == "OBSERVED"]
    assert len(observed) == int(item["assessed"])
    for r in records.values():
        assert r["source"] == item["source"] and r["indicator"] == item["indicator"]
        if r["coverage"] != "OBSERVED":
            assert r["meets_criterion"] == ""
            continue
        expected = int(r["count"]) > 0 if r["source"] == "repository" else int(r["count"]) == 0
        assert r["meets_criterion"] == str(expected)
    assert sum(r["meets_criterion"] == "True" for r in observed) == int(item["projects"])
    assert sum(int(r["count"]) for r in observed) == int(item["total"])

cli = rows("cli-features")
recommendations = rows("seemann")
interfaces = index(rows("cli-projects"), "project")
assert set(interfaces) == set(projects) and len(cli) == 18
assert [int(s["number"]) for s in recommendations] == list(range(1, 11))
for row in cli + recommendations:
    if not row["key"]:
        assert not row["assessed"] and not row["observed"]
        continue
    values = [r[row["key"]] for r in interfaces.values()]
    assert set(values) <= {"True", "False", ""}
    assert values.count("True") == int(row["observed"])
    assert sum(bool(v) for v in values) == int(row["assessed"])
overview = index(rows("python-overview"), "tool")
assert set(overview) == {projects[p["id"]]["name"] for p in python}
for p in python:
    project = projects[p["id"]]
    record = overview[project["name"]]
    assert record["revision"] == project["repository"]["snapshot_commit"]
    inventory = project["dependency_advisories"]["observed"]["conda_packages"]
    assert [x["version"] for x in inventory if x["name"] == "python"] == [record["python_inventory"]]
diagnostics = rows("diagnostic-coverage")
assert len(diagnostics) == 210 and all(d["result"] == "Unknown" for d in diagnostics)
coverage = []
for marker in ("traceback", "deprecation warning"):
    reasons = [r["evidence_or_reason"] for r in diagnostics if r["marker"] == marker]
    coverage.append([reasons.count("Streams unavailable"),
                     reasons.count("Saved execution identity differs or is incomplete")])
assert coverage == [[85, 7], [45, 3]]
data = dict(
    cli=cli, recommendations=recommendations, overview=list(overview.values()), coverage=coverage,
    conventionDisplay=display,
    lint=lint,
    lintRecords=details,
    snapshot=snapshot["snapshot_date"],
    sha256=hashes,
    resources=list(fields),
    scenarios=scenarios,
    common=common,
    python=python,
    conventions=summary,
)
(web / "src/usability.json").write_text(json.dumps(data, indent=2) + "\n")
