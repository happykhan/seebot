"""Produce normalized command observations, coverage, and language-stratified counts."""

import argparse
import json
from collections import Counter
from pathlib import Path

from collect_metadata import key, rows
from reconcile import SITE, index, table

CHECKS = {
    "helpText": ("help", "help_keyword", bool),
    "helpExit": ("help", "exit", lambda n: n == 0),
    "versionText": ("version", "version_string", bool),
    "unknownOption": ("invalid", "exit", lambda n: n != 0),
    "noArguments": ("noargs", "sizes", any),
    "helpNoDeprecation": ("help", "deprecation", lambda v: not v),
    "unknownNoTraceback": ("invalid", "traceback", lambda v: not v),
    "bareNoTraceback": ("noargs", "traceback", lambda v: not v),
}
PYTHON = set(list(CHECKS)[-3:])


def count(data):
    n = len(data)
    statuses = Counter(x["status"] for x in data)
    yes = sum(x["positive"] is True for x in data)
    no = sum(x["positive"] is False for x in data)
    assessed = yes + no
    assert assessed == statuses["OBSERVED"]
    total = n - statuses["NOT_APPLICABLE"]
    return dict(
        positive=yes,
        negative=no,
        assessed=assessed,
        total=total,
        unresolved=total - assessed,
        notRun=statuses["NOT_RUN"],
        error=statuses["ERROR"],
        timeout=statuses["UNTESTABLE"],
        inapplicable=statuses["NOT_APPLICABLE"],
        low=yes / total if total else None,
        high=(total - no) / total if total else None,
    )


def command_data(run):
    tools = json.loads((SITE / "december.json").read_bytes())
    histories = json.loads((SITE / "trends.json").read_bytes())["projects"]
    linkage = []
    for tool in tools:
        h = histories[tool["project"]]
        record = dict(id=h["repoId"], sha=h["revision"])
        path = run / "evidence/metadata" / (key(record) + ".json")
        tree = json.loads(path.read_bytes())
        assert tree["id"] == record["id"] and tree["object"]["oid"] == record["sha"]
        assert tree["url"].lower() == h["repository"].lower()
        language = tree["primaryLanguage"]["name"]
        tool["language"] = "cpp" if language == "C++" else language.lower()
        linkage.append(
            dict(
                package=tool["project"],
                repository=tree["url"],
                repoId=tree["id"],
                revision=h["revision"],
                leadingLanguage=language,
                group=tool["language"],
            )
        )
    table(run / "analysis/build-repositories.csv", linkage)
    (SITE / "verifiedCommands.json").write_text(
        json.dumps(tools, indent=2, ensure_ascii=False) + "\n"
    )
    rows_out = []
    markers = list(tools[0]["markers"])
    for tool in tools:
        items = {r["probe"]: r for r in tool["probes"]}
        assert len(items) == len(tool["probes"])
        for metric in list(CHECKS) + markers:
            scenario, field, op = CHECKS.get(metric, ("help", metric, bool))
            x = items.get(scenario, {})
            status = x.get("status", "NOT_RUN")
            if metric in PYTHON and tool["language"] != "python":
                status = "NOT_APPLICABLE"
            value = tool["markers"][metric] if metric in markers else x.get(field)
            if status == "OBSERVED":
                assert value is not None
            rows_out.append(
                dict(
                    package=tool["project"],
                    language=tool["language"],
                    scenario=scenario,
                    item=metric,
                    status=status,
                    field=field,
                    raw=json.dumps(value),
                    positive=op(value) if status == "OBSERVED" else None,
                    run=tool["run"],
                    started=x.get("started_at"),
                    stdout=x.get("stdout_sha256"),
                    stderr=x.get("stderr_sha256"),
                )
            )
    assert len(rows_out) == 70 * (len(CHECKS) + len(markers))
    out = run / "analysis"
    table(out / "command-observations.csv", rows_out)
    summary = []
    for lang in ["all", *sorted({r["language"] for r in rows_out})]:
        for metric in list(CHECKS) + markers:
            group = [
                r
                for r in rows_out
                if r["item"] == metric and (lang == "all" or r["language"] == lang)
            ]
            summary.append(dict(language=lang, item=metric, **count(group)))
    table(out / "capabilities.csv", summary)
    print([(r["item"], r["positive"], r["assessed"]) for r in summary[:8]])


def coverage(run):
    out = run / "analysis"
    packages = index(out / "dispositions.csv")
    repositories = json.loads((out / "repositories.json").read_bytes())
    status = index(out / "package-months.csv")
    pilot = json.loads((SITE / "study.json").read_bytes())["projects"]
    stewards = {x["name"]: x for x in pilot}
    commands = {x["project"]: x for x in json.loads((SITE / "verifiedCommands.json").read_bytes())}
    checks = json.loads((out / "lint.json").read_bytes())
    assessed = {r["package"]: r["status"] for r in checks}
    cases = rows(out / "controls.csv")
    matrix = []
    for name in sorted(set(packages) | set(stewards) | set(commands)):
        d = packages.get(name, {})
        a = commands.get(name)
        p = stewards.get(name)
        repo = repositories.get(d.get("repoId"))
        line = dict(
            package=name,
            cohort=d.get("cohort", "pilot"),
            eligibility=d.get("eligibility", "outside"),
            repository=d.get("repoId", ""),
            language=(repo or {}).get("language") or "UNKNOWN",
            activity=status.get(name, {}).get("band", "outside"),
            downloadMonths=status.get(name, {}).get("months"),
            readme=repo["documents"]["readme"]["status"]
            if repo
            else "UNMAPPED"
            if d
            else "OUTSIDE",
            inventory="OBSERVED" if repo and repo["files"] else "UNAVAILABLE" if d else "OUTSIDE",
            stewardship="OBSERVED" if p else "NOT_RUN",
            history=p["coverage"] if p else "NOT_RUN",
            build="OBSERVED" if a else "NOT_RUN",
            buildLanguage=a["language"] if a else "",
            lint=assessed.get(name, "NOT_APPLICABLE" if a else "NOT_RUN"),
        )
        probes = {r["probe"]: r["status"] for r in a["probes"]} if a else {}
        for scenario in ("help", "version", "invalid", "noargs"):
            line[scenario] = probes.get(scenario, "NOT_RUN")
        for scenario in ("missing_input", "empty_input", "malformed_input", "wrong_format"):
            line[scenario] = next(
                (x["status"] for x in cases if x["package"] == name and x["scenario"] == scenario),
                "NOT_RUN",
            )
        matrix.append(line)
    assert sum(x["build"] == "OBSERVED" for x in matrix) == 70
    assert sum(x["stewardship"] == "OBSERVED" for x in matrix) == 60
    table(out / "coverage.csv", matrix)
    groups = []
    for field in ("cohort", "language", "eligibility", "activity"):
        for v in sorted({x[field] for x in matrix}):
            g = [x for x in matrix if x[field] == v]
            groups.append(
                dict(
                    group=field,
                    value=v,
                    packages=len(g),
                    **{
                        k: sum(x[k] == "OBSERVED" for x in g)
                        for k in list(matrix[0])[7:]
                        if k not in ("buildLanguage", "history")
                    },
                )
            )
    table(out / "coverage-groups.csv", groups)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    ap = argparse.ArgumentParser()
    ap.add_argument("run", type=Path)
    args = ap.parse_args()
    command_data(args.run)
    coverage(args.run)
