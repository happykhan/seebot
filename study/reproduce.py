"""Offline consistency checks for the expanded Seebot evidence release. Standard library only."""

import csv
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median


def verify(root):
    def read(name):
        with (root / name).open(encoding="utf-8") as f:
            return list(csv.DictReader(f))

    def load(name):
        return json.loads((root / name).read_bytes())

    for line in (root / "SHA256SUMS").read_text().splitlines():
        sha, path = line.split("  ", 1)
        assert hashlib.sha256((root / path).read_bytes()).hexdigest() == sha, path
    reports = load("reports.json")
    claims = {r["key"]: r for r in read("claims.csv")}

    def check(key, value):
        assert float(claims[key]["value"]) == float(value), (key, value)

    screen = read("frame-review.csv")
    check("frame.names", len({r["package"] for r in screen}))
    data = read("package-months.csv")
    assert len(data) == len({r["package"] for r in data})
    for r in data:
        name = r["package"]
        report = reports[name]
        observed = [x for x in report["downloads"] if x is not None]
        assert len(observed) == int(r["months"])
        assert len(report["downloads"]) == 12
        assert all(
            (int(r[m]) if r[m] else None) == n
            for m, n in zip(report["months"], report["downloads"], strict=True)
        )
        assert sum(observed) == int(r["downloads"] or 0)
        assert (report["repository"] or {}).get("repoId", "") == r["repoId"]
    for r in read("activity.csv"):
        group = [
            x
            for x in data
            if (r["cohort"] == "expanded" or x["cohort"] == "original")
            and (r["band"] == "All" or r["band"] == x["band"])
        ]
        totals = [int(x["downloads"]) for x in group if x["downloads"]]
        assert len(group) == int(r["packages"]) and sum(totals) == int(r["recorded"])
        assert median(totals) == float(r["median"])
        assert len({x["repoId"] for x in group if x["repoId"]}) == int(r["repositories"])
    quiet = [x for x in data if x["band"] in {"2–3 years", "3–5 years", "5+ years"}]
    check("quiet.repositories", len({x["repoId"] for x in quiet}))
    check("quiet.downloads", sum(int(x["downloads"]) for x in quiet))
    check(
        "quiet.other",
        sum(
            x["signal"]
            in {
                "Associated thread creation only",
                "Associated comment or review",
                "Other branch, release or merge",
            }
            for x in read("other-activity.csv")
        ),
    )
    repos = load("repositories.json")
    for r in read("document-summary.csv"):
        values = []
        for repo in repos.values():
            marks = repo["documents"]["readme"].get("lines", {})
            files = repo["files"] or {}
            if r["item"] in marks:
                values.append(bool(marks[r["item"]]))
            elif r["item"] in files:
                values.append(bool(files[r["item"]]))
        assert (sum(values), len(values)) == (int(r["yes"]), int(r["assessed"]))
    histories = defaultdict(list)
    for x in read("project-months.csv"):
        histories[x["package"]].append(x)
    for y in range(5):
        each = []
        for project in histories.values():
            group = [x for x in project if int(x["month"]) // 12 == y]
            assert len(group) == 12
            each.append([sum(int(x[k]) for x in group) for k in ("commits", "replies")])
        for i, k in enumerate(("commits", "replies")):
            check(f"year.{y + 1}.{k}", sum(x[i] for x in each))
            check(f"year.{y + 1}.{k}Median", median(x[i] for x in each))
        check(f"year.{y + 1}.activeMonthsParticipating", sum(any(x) for x in each))
    issues = read("issues.csv")
    for r in read("issue-outcomes.csv"):

        def by(v, r=r):
            return bool(v) and float(v) <= 86400 * int(r["day"])

        group = [
            x
            for x in issues
            if str(by(x["replySeconds"])) == r["reply"]
            and str(by(x["closureSeconds"])) == r["closed"]
        ]
        assert len(group) == int(r["issues"])
        size = Counter(x["repoId"] for x in issues)
        assert (
            abs(
                sum(1 / size[x["repoId"]] for x in group) / len(size)
                - float(r["equalProjectFraction"])
            )
            < 1e-10
        )
    observations = read("command-observations.csv")
    for r in read("capabilities.csv"):
        g = [
            x
            for x in observations
            if x["item"] == r["item"] and r["language"] in ("all", x["language"])
        ]
        assert sum(x["positive"] == "True" for x in g) == int(r["positive"])
        assert sum(x["status"] == "OBSERVED" for x in g) == int(r["assessed"])
    for x in observations:
        assert (x["positive"] != "") == (x["status"] == "OBSERVED")
    controls = read("controls.csv")
    for r in read("control-summary.csv"):
        g = [
            x
            for x in controls
            if x["scenario"] == r["case"]
            and x["status"] == "OBSERVED"
            and (r["subset"] == "observed" or x["matched"] == "True")
        ]
        assert sum(int(x["exit"]) != 0 for x in g) == int(r["nonzero"])
        assert len(g) == int(r["assessed"])
    release = load_release(root)
    audit = read("masked-decisions.csv")
    assert len(audit) == len({x["package"] for x in audit}) == 360
    check("audit.agree", sum(x["A"] == x["B"] for x in audit))
    check("audit.queue", sum(x["A"] != x["B"] or x["A"] == "unresolved" for x in audit))
    for row in read("audit-summary.csv"):
        votes = Counter((x["A"], x["B"]) for x in audit if x["stratum"] == row["stratum"])
        assert votes.total() == int(row["sample"])
        for a, b in votes:
            assert int(row[f"A_{a}_B_{b}"]) == votes[a, b]
    extra = {
        x["package"] for x in read("supplement-screen.csv") if x["rule"] == "supplementary match"
    }
    check("supplement.names", len(extra))
    fixed = {x["package"] for x in data}
    assert not extra & fixed
    assert extra == {x["package"] for x in read("supplement-reports.csv")}
    assert fixed | extra | {k for k, v in reports.items() if v["history"]} == set(reports)
    linked = defaultdict(set)
    for name, r in reports.items():
        if r["repository"]:
            linked[r["repository"]["repoId"]].add(name)
    for name, r in reports.items():
        assert name == r["package"] and r["release"] == release
        if r["repository"]:
            assert set(r["shared"]) == linked[r["repository"]["repoId"]]
        if r["command"]:
            assert r["command"]["binary"] == r["inventory"]["binary"]
    handover = read("handover-observations.csv")
    assert len(handover) == len({(x["packages"], x["indicator"]) for x in handover}) == 840
    for row in read("handover.csv"):
        states = Counter(x["state"] for x in handover if x["indicator"] == row["item"])
        assert states.total() == 60
        for k in ("present", "absent", "unclear", "unavailable"):
            assert states["absent after complete search" if k == "absent" else k] == int(row[k])
    for r in load("lint.json"):
        assert r["status"] == "OBSERVED" and r["files"] > 0
    check("lint.files", sum(x["files"] for x in load("lint.json")))
    for rule in load("lint.json")[0]["counts"]:
        check("lint." + rule, sum(x["counts"][rule] == 0 for x in load("lint.json")))
    print(
        len(screen),
        "screened;",
        len(data),
        "candidates;",
        len(repos),
        "repositories;",
        len(reports),
        "reports;",
        len(issues),
        "issues;",
        len(observations),
        "command checks. Verified.",
    )


def load_release(root):
    return (root / "RELEASE").read_text().strip()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    verify(Path(__file__).resolve().parent)
