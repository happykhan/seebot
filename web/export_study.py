"""Offline only: python3 web/export_study.py /path/to/pilot60 (Python 3.11+)."""

import csv
import json
import sys
from datetime import datetime, timedelta
from hashlib import sha256
from pathlib import Path
from shutil import copyfile

root = Path(sys.argv[1])
web = Path(__file__).resolve().parent
hashes = {}


def rows(name):
    path = root / f"{name}.csv"
    hashes[name] = sha256(path.read_bytes()).hexdigest()
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def index(name, key="repo_id"):
    source = rows(name)
    result = {r[key]: r for r in source}
    assert len(result) == len(source) == 60
    return result


sample = index("sample")
assert hashes["sample"] == "403746e0adb8ac525ccf6733a0cf9a82f95c4ff92d1c681fcdef435345755488"
activity = index("maintenance")
points = index("workshop/figure2", "package")
readmes = index("workshop/figure5-evidence")
policies = index("workshop/ai-policy")
coverage = index("workshop/history-coverage", "package")
months = rows("workshop/project-months")
resources = rows("handover-followup")
issues = rows("issue-sample")
issue_coverage = index("issue-coverage")
milestones = rows("workshop/figure3")
states = ["present", "absent after complete search", "unclear", "unavailable"]
assert all(int(r["unknown_reply"]) == 0 for r in rows("response-summary"))
assert len(months) == 37 * 60 and len(issues) == 650 and len(resources) == 840


def annual(name):
    data = [r for r in months if r["package"] == name]
    if coverage[name]["coverage"] != "included":
        assert not data
        return None
    assert [int(r["month"]) for r in data] == list(range(60))
    years = []
    for i in range(0, 60, 12):
        year = data[i : i + 12]
        years.append(
            dict(
                commits=sum(int(r["commits"]) for r in year),
                months=sum(int(r["commits"]) > 0 for r in year),
                replies=sum(int(r["replies"]) for r in year),
            )
        )
    return years


def outcome(issue, day):
    end = datetime.fromisoformat(issue["opened"]) + timedelta(days=day)
    reply, closure = [
        bool(issue[k]) and datetime.fromisoformat(issue[k]) <= end for k in ("reply", "closure")
    ]
    return [(False, False), (True, False), (True, True), (False, True)].index((reply, closure))


projects = []
for rid, record in sorted(sample.items(), key=lambda item: item[1]["packages"]):
    a, doc = activity[rid], readmes[rid]
    policy = policies[rid]
    assert policy["revision"] == record["sha"] and policy["result"] == "No match"
    name = record["packages"]
    assert name == a["packages"] == doc["packages"] and a["repository"] == record["repository"]
    assert points[name]["date"] == a["latest_date"] == doc["last_event"]
    assert points[name]["downloads"] == a["downloads"] and not a["missing"]
    handover = {r["indicator"]: states.index(r["state"]) for r in resources if r["repo_id"] == rid}
    assert len(handover) == 14
    selected = [r for r in issues if r["repo_id"] == rid]
    assert len(selected) == int(issue_coverage[rid]["sampled"])
    outcomes = [outcome(i, 365) for i in selected]
    projects.append(
        dict(
            name=name,
            repository=a["repository"],
            paper=record["publication_url"],
            publication=a["index_date"],
            coverage=coverage[name]["coverage"],
            years=annual(name),
            event=a["event"],
            date=a["latest_date"],
            source=a["event_url"],
            limited=a["truncated"],
            downloads=int(a["downloads"]),
            months=float(points[name]["months"]),
            band=a["recency"],
            issues=[outcomes.count(i) for i in range(4)] if selected else None,
            handover=handover,
            statement=doc["readme_category"],
            aiScope=policy["scope"],
            aiPolicy=policy["result"],
            agentFiles=policy["agent_files"],
            readme=doc["source_url"],
        )
    )

bars = []
for row in milestones:
    day = int(row["days"])
    outcomes = [outcome(i, day) for i in issues]
    counts = [outcomes.count(i) for i in range(4)]
    assert counts == [
        int(row[k])
        for k in ("Neither reply nor closure", "Reply only", "Reply and closure", "Closure only")
    ]
    assert sum(counts[:2]) == int(row["no_closure"])
    bars.append(dict(day=day, counts=counts))

data = dict(
    cutoff="2026-12-22T17:25:24Z",
    downloads="2025-11/2026-10",
    projects=projects,
    bars=bars,
    sha256=hashes,
)
(web / "src/study.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
dest = web / "public/maintenance-example"
dest.mkdir(exist_ok=True)
for file in ("MAINTENANCE.yml", "README.md"):
    copyfile(root / "workshop/maintenance-example" / file, dest / file)
