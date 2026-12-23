"""Reconstruct the fixed candidate frame and nested study from dated CSV files."""

import argparse
import csv
import gzip
import json
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from statistics import mean, median

from collect_metadata import digest, rows, write

SITE = Path(__file__).resolve().parents[1] / "web/src"
MONTHS = ["2025-11", "2025-12"] + [f"2026-{i:02}" for i in range(1, 11)]


def table(path, data):
    tmp = path.with_suffix(".part")
    with tmp.open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(data[0]))
        writer.writeheader()
        writer.writerows(data)
    tmp.replace(path)


def index(path, key="package"):
    data = rows(path)
    result = {r[key]: r for r in data}
    assert len(data) == len(result)
    return result


def nested(root, out):
    source = root / "pilot60"
    site = json.loads((SITE / "study.json").read_bytes())
    for name, sha in site["sha256"].items():
        assert digest((source / (name + ".csv")).read_bytes()) == sha, name
    sample = index(source / "sample.csv", "repo_id")
    projects = {p["name"]: p for p in site["projects"]}
    assert len(sample) == len(projects) == 60
    maintenance = index(source / "maintenance.csv", "repo_id")
    for ident, r in sample.items():
        p = projects[r["packages"]]
        m = maintenance[ident]
        assert r["repository"] == p["repository"] and int(r["downloads"]) == p["downloads"]
        assert m["event"] == p["event"] and m["latest_date"].startswith(p["date"])
    histories = defaultdict(dict)
    for r in rows(source / "workshop/project-months.csv"):
        month = int(r["month"])
        h = histories[r["package"]]
        assert month not in h
        h[month] = (int(r["commits"]), int(r["replies"]))
    assert len(histories) == 37 and all(set(h) == set(range(60)) for h in histories.values())
    years = []
    for y in range(5):
        results = []
        for name, h in histories.items():
            subset = [h[t] for t in range(12 * y, 12 * y + 12)]
            a, b = map(sum, zip(*subset, strict=True))
            commit_months = sum(bool(x) for x, _ in subset)
            assert projects[name]["years"][y] == dict(commits=a, replies=b, months=commit_months), (
                name
            )
            results.append((a, b, commit_months, sum(bool(x or z) for x, z in subset)))
        group = dict(year=y + 1, projects=len(results))
        for metric, values in zip(
            ("commits", "replies", "commitMonths", "activeMonths"),
            zip(*results, strict=True),
            strict=True,
        ):
            group[metric] = sum(values)
            group[metric + "Median"] = median(values)
            group[metric + "Participating"] = sum(bool(n) for n in values)
        years.append(group)
    table(out / "publication-years.csv", years)
    issues = rows(source / "issue-sample.csv")
    assert len({r["url"] for r in issues}) == len(issues) == 650
    size = Counter(r["repo_id"] for r in issues)
    assert len(size) == 50 and max(size.values()) <= 25
    coverage = index(source / "issue-coverage.csv", "repo_id")
    assert coverage.keys() == sample.keys()
    assert all(int(r["sampled"]) == size[k] for k, r in coverage.items())
    outcomes = []
    for bar in site["bars"]:
        by_project = defaultdict(Counter)
        for r in issues:
            assert r["comments_complete"] == "True"
            end = datetime.fromisoformat(r["opened"]) + timedelta(days=bar["day"])
            reply = bool(r["reply"]) and datetime.fromisoformat(r["reply"]) <= end
            closed = bool(r["closure"]) and datetime.fromisoformat(r["closure"]) <= end
            by_project[r["repo_id"]][(reply, closed)] += 1
        for i, code in enumerate([(False, False), (True, False), (True, True), (False, True)]):
            total = sum(c[code] for c in by_project.values())
            assert total == bar["counts"][i], (bar["day"], code, total)
            outcomes.append(
                dict(
                    day=bar["day"],
                    reply=code[0],
                    closed=code[1],
                    issues=total,
                    denominator=len(issues),
                    projects=len(size),
                    participating=sum(bool(c[code]) for c in by_project.values()),
                    equalProjectFraction=mean(c[code] / size[k] for k, c in by_project.items()),
                )
            )
    table(out / "issue-outcomes.csv", outcomes)
    lights = defaultdict(dict)
    for r in rows(source / "handover-followup.csv"):
        k = r["indicator"]
        assert r["repo_id"] in sample and r["repo_id"] not in lights[k]
        lights[k][r["repo_id"]] = r["state"]
    assert len(lights) == 14 and all(v.keys() == sample.keys() for v in lights.values())
    controls = []
    for k, v in lights.items():
        c = Counter(v.values())
        yes, no = c["present"], c["absent after complete search"]
        assert yes + no + c["unclear"] + c["unavailable"] == 60
        controls.append(
            dict(
                item=k,
                present=yes,
                absent=no,
                unclear=c["unclear"],
                unavailable=c["unavailable"],
                assessed=yes + no,
                lower=yes / 60,
                upper=(60 - no) / 60,
            )
        )
    table(out / "handover.csv", controls)
    return dict(
        repositories=len(sample),
        limited=sum(bool(p["limited"]) for p in projects.values()),
        issues=len(issues),
        projectsWithIssues=len(size),
        years=years,
    )


def frame(root, out):
    census = index(root / "census.csv")
    with gzip.open(root / "raw/channel.json") as stream:
        channel = json.load(stream)["packages"]
    assert channel.keys() == census.keys() and len(channel) == 13184
    activity = index(root / "activity/packages.csv")
    priority = index(root / "activity/review.csv")
    monthly = index(root / "activity/monthly.csv")
    repo = index(root / "activity/expanded-repositories.csv", "repo_id")
    selected = index(root / "refresh-20261223/census/packages.csv")
    assert len(repo) == 2078 and len(selected) == 2298
    assert set(activity) == set(priority) | {
        k for k, v in census.items() if v["decision"] == "supported"
    }
    entries = []
    candidates = []
    for name, r in sorted(census.items()):
        a = activity.get(name, {})
        group = a.get("cohort", "outside")
        assert (group in ("original", "additional")) == (name in selected)
        review = priority.get(name, {})
        command = review.get("command") or r["executable"]
        reason = a.get("review_basis") or review.get("basis") or r["cli_method"]
        entries.append(
            dict(
                package=name,
                screen=r["decision"],
                stratum="priority" if review else r["decision"],
                cohort=group,
                version=r["version"],
                purposeMarker=r["summary_hit"] or r["description_hit"],
                component=command,
                interface=r["cli_method"],
                basis=reason,
                recipe=r["recipe"],
                mapping=a.get("link_basis", ""),
                repoId=a.get("repo_id", ""),
            )
        )
        if name not in selected:
            continue
        ident = a["repo_id"]
        assert ident == selected[name]["repo_id"]
        if ident:
            assert repo[ident]["repository"] == a["repository"]
        values = [int(monthly[name][m]) if monthly.get(name, {}).get(m) else None for m in MONTHS]
        observed = [n for n in values if n is not None]
        assert len(observed) == int(a["months_observed"]) and sum(observed) == int(
            a["downloads"] or 0
        ), name
        candidates.append(
            dict(
                package=name,
                cohort=group,
                repoId=ident,
                band=a["activity"] if ident else "Unmapped",
                months=len(observed),
                downloads=sum(observed) if observed else None,
                **dict(zip(MONTHS, values, strict=True)),
            )
        )
    table(out / "screening.csv", entries)
    table(out / "package-months.csv", candidates)
    totals = []
    for cohort in ["original", "expanded"]:
        subset = [x for x in candidates if cohort == "expanded" or x["cohort"] == cohort]
        for band in ["All", *sorted({x["band"] for x in subset})]:
            g = [x for x in subset if band == "All" or x["band"] == band]
            amounts = [x["downloads"] for x in g if x["downloads"] is not None]
            ids = {x["repoId"] for x in g if x["repoId"]}
            complete = [x["downloads"] for x in g if x["months"] == 12]
            totals.append(
                dict(
                    cohort=cohort,
                    band=band,
                    packages=len(g),
                    repositories=len(ids),
                    mapped=sum(bool(x["repoId"]) for x in g),
                    recorded=sum(amounts),
                    observed=len(amounts),
                    median=median(amounts) if amounts else None,
                    complete=len(complete),
                    completeTotal=sum(complete),
                    missingMonths=sum(12 - x["months"] for x in g),
                    withoutLargest=sum(amounts) - max(amounts, default=0),
                )
            )
    assert [
        (x["packages"], x["repositories"], x["recorded"]) for x in totals if x["band"] == "All"
    ] == [(1918, 1766, 27847837), (2298, 2078, 35110959)]
    assert len({x["repoId"] for x in candidates if x["repoId"]}) == 2078
    table(out / "activity.csv", totals)
    return [x for x in totals if x["band"] == "All"]


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    ap = argparse.ArgumentParser()
    ap.add_argument("root", type=Path)
    ap.add_argument("run", type=Path)
    args = ap.parse_args()
    out = args.run / "analysis"
    res = dict(frame=frame(args.root, out), nested=nested(args.root, out))
    print(res)
    write(args.run / "validation/reconciled.json", res)
