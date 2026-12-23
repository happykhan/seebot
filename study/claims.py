"""Regenerate the claim ledger from normalized observations, without manuscript input."""

import argparse
import json
from collections import Counter
from pathlib import Path
from statistics import median

from collect_metadata import rows
from reconcile import SITE, index, table


def main(root, run):
    out = run / "analysis"
    ledger = []

    def add(
        key,
        value,
        denominator,
        unit,
        source,
        computation,
        destination="Paper; website; evidence",
        rounding="exact",
    ):
        ledger.append(
            dict(
                key=key,
                value=value,
                denominator=denominator,
                units=unit,
                source=source,
                computation=computation,
                rounding=rounding,
                destinations=destination,
            )
        )

    screen = index(out / "frame-review.csv")
    add("frame.names", len(screen), len(screen), "names", "frame-review.csv", "unique package")
    for group, n in Counter(x["cohort"] for x in screen.values()).items():
        add("frame." + group, n, len(screen), "names", "frame-review.csv", "count cohort=" + group)
    for k, n in Counter(x["stratum"] for x in screen.values()).items():
        add("stratum." + k, n, len(screen), "names", "frame-review.csv", "count stratum=" + k)
    d = index(out / "dispositions.csv")
    data = index(out / "package-months.csv")
    assert d.keys() == data.keys()
    quiet = {"2–3 years", "3–5 years", "5+ years"}
    archives = index(root / "activity/expanded-repositories.csv", "repo_id")
    confirmed = [
        k
        for k, r in data.items()
        if r["band"] in quiet and archives[r["repoId"]]["archived"] == "False"
    ]
    for scope, selected in {
        "expanded": list(data),
        "quietConfirmed": confirmed,
        "original": [k for k, r in d.items() if r["cohort"] == "original"],
        "provisional": [k for k, r in d.items() if r["eligibility"] == "eligible"],
        "quiet": [k for k, r in data.items() if r["band"] in quiet],
        "originalQuiet": [
            k for k, r in data.items() if r["band"] in quiet and r["cohort"] == "original"
        ],
    }.items():
        group = [data[k] for k in selected]
        amounts = [int(x["downloads"]) for x in group if x["downloads"]]
        ids = {x["repoId"] for x in group if x["repoId"]}
        for metric, value, unit, expr in [
            ("names", len(group), "names", "count"),
            ("linked", sum(bool(x["repoId"]) for x in group), "names", "count nonempty repoId"),
            ("repositories", len(ids), "repositories", "unique nonempty repoId"),
            ("complete", sum(x["months"] == "12" for x in group), "names", "months = 12"),
            ("downloads", sum(amounts), "downloads", "sum recorded months"),
            ("median", median(amounts), "downloads", "median among nonmissing totals"),
        ]:
            add(
                f"{scope}.{metric}",
                value,
                len(amounts) if metric == "median" else len(group),
                unit,
                "package-months.csv; dispositions.csv",
                scope + ": " + expr,
            )
    evidence = index(root / "activity/stewardship.csv", "repo_id")
    members = {r["repoId"] for r in data.values() if r["band"] in quiet}
    add(
        "quiet.archiveUnknown",
        sum(not archives[k]["archived"] for k in members),
        len(members),
        "repositories",
        "reports.json",
        "long interval with empty archive field",
    )
    totals = [int(x["downloads"]) for x in data.values() if x["band"] in quiet and x["downloads"]]
    add(
        "quiet.withoutLargest",
        sum(totals) - max(totals),
        len(totals) - 1,
        "downloads",
        "package-months.csv",
        "remove one largest observed long-interval name",
    )
    add(
        "quiet.completeTotal",
        sum(
            int(x["downloads"]) for x in data.values() if x["band"] in quiet and x["months"] == "12"
        ),
        sum(x["band"] in quiet and x["months"] == "12" for x in data.values()),
        "downloads",
        "package-months.csv",
        "long interval with twelve recorded months",
    )
    assert members == {k for k, r in evidence.items() if r["activity"] != "Archived"}
    active = {
        "Associated comment or review",
        "Other branch, release or merge",
        "Associated thread creation only",
    }
    relevant = [evidence[k] for k in sorted(members)]
    table(
        out / "other-activity.csv",
        [
            {
                k: r[k]
                for k in (
                    "repo_id",
                    "signal",
                    "expanded_downloads",
                    "lifecycle",
                    "evidence_date",
                    "event_date",
                    "event_url",
                    "branch_link",
                    "branch_date",
                    "truncated",
                    "missing_details",
                )
            }
            for r in relevant
        ],
    )
    other = [r for r in relevant if r["signal"] in active]
    add(
        "quiet.other",
        len(other),
        len(relevant),
        "repositories",
        "other-activity.csv",
        "signal in " + str(sorted(active)),
    )
    add(
        "quiet.otherDownloads",
        sum(int(r["expanded_downloads"]) for r in other),
        len(other),
        "downloads",
        "other-activity.csv",
        "sum expanded_downloads for quiet.other",
    )
    for field in ("signal", "lifecycle"):
        for value, n in Counter(r[field] for r in relevant).items():
            add(
                "quiet." + field + "." + value,
                n,
                len(relevant),
                "repositories",
                "other-activity.csv",
                field + " = " + value,
            )
    for item in rows(out / "document-summary.csv"):
        add(
            "docs." + item["item"],
            item["yes"],
            item["assessed"],
            "repositories",
            "repositories.json",
            "count nonempty root path or positive first line for "
            + item["item"]
            + "; exclude unassessed",
        )
    for item in rows(out / "handover.csv"):
        add(
            "handover." + item["item"],
            item["present"],
            item["assessed"],
            "projects",
            "handover.csv",
            "present / (present + confirmed absent)",
        )
    for row in rows(out / "publication-years.csv"):
        for col, val in row.items():
            if col not in ("year", "projects"):
                add(
                    "year." + row["year"] + "." + col,
                    val,
                    row["projects"],
                    "projects"
                    if col.endswith("Participating")
                    else "months"
                    if "Months" in col
                    else "events",
                    "project-months.csv",
                    "group by project and floor(month/12); " + col,
                )
    study = json.loads((SITE / "study.json").read_bytes())["projects"]
    for field in ("band", "statement", "aiPolicy", "aiScope"):
        for value, n in Counter(r[field] for r in study).items():
            add(
                "study." + field + "." + value,
                n,
                len(study),
                "projects",
                "study.json",
                field + " = " + value,
            )
    for r in rows(out / "issue-outcomes.csv"):
        key = f"issue.{r['day']}.reply{r['reply']}.closed{r['closed']}"
        add(
            key,
            r["issues"],
            r["denominator"],
            "issues",
            "issue-outcomes.csv",
            "count mutually exclusive state by day",
        )
        add(
            key + ".equal",
            round(100 * float(r["equalProjectFraction"]), 1),
            r["projects"],
            "percent",
            "issue-outcomes.csv",
            "100 × mean of project proportions",
            "Paper; evidence",
            "one decimal",
        )
    for r in rows(out / "capabilities.csv"):
        if int(r["total"]):
            add(
                f"cli.{r['language']}.{r['item']}",
                r["positive"],
                r["assessed"],
                "commands",
                "command-observations.csv",
                "sum positive among OBSERVED by language and item",
            )
    observations = rows(out / "command-observations.csv")
    probes = {
        (r["package"], r["scenario"]): r["status"]
        for r in observations
        if r["item"] in ("helpText", "versionText", "unknownOption", "noArguments") and r["started"]
    }
    assert len(probes) == 264
    for status, n in Counter(probes.values()).items():
        add(
            "probe." + status,
            n,
            len(probes),
            "probes",
            "command-observations.csv",
            "unique attempted package × scenario by status",
        )
    for r in rows(out / "control-summary.csv"):
        for key in ("nonzero", "stderrText", "traceback"):
            add(
                f"controls.{r['subset']}.{r['case']}.{key}",
                r[key],
                r["assessed"],
                "commands",
                "controls.csv",
                "count true for subset, scenario and field",
            )
    lint = json.loads((out / "lint.json").read_bytes())
    for rule in lint[0]["counts"]:
        complete = [r for r in lint if r["status"] == "OBSERVED" and r["files"]]
        add(
            "lint." + rule,
            sum(r["counts"][rule] == 0 for r in complete),
            len(complete),
            "repositories",
            "lint.json",
            "zero findings among completed analyses of nonempty roots",
        )
    for source, cols in [
        ("activity", ["cohort", "band"]),
        ("document-summary", ["item"]),
        ("handover", ["item"]),
        ("coverage-groups", ["group", "value"]),
    ]:
        for r in rows(out / (source + ".csv")):
            for k, v in r.items():
                if k in cols or not v or k == "reasons":
                    continue
                denominator = r.get("total", r.get("packages", 60))
                unit = {
                    "activity": "names",
                    "coverage-groups": "names",
                    "handover": "projects",
                    "document-summary": "repositories",
                }[source]
                if source == "activity":
                    if k == "median":
                        denominator = r["observed"]
                        unit = "downloads per observed name"
                    if k == "completeTotal":
                        denominator = r["complete"]
                    if k in ("completeTotal", "recorded", "withoutLargest"):
                        unit = "downloads"
                    if k == "repositories":
                        unit = "repositories"
                    if k == "missingMonths":
                        unit = "package-months"
                if k in ("lower", "upper"):
                    unit = "fraction"
                add(
                    source + "." + ".".join(r[c] for c in cols) + "." + k,
                    v,
                    denominator,
                    unit,
                    source + ".csv",
                    "read named cell for " + str([r[c] for c in cols]),
                    "Tables; evidence",
                )
    linked = index(out / "build-repositories.csv")
    commands = {x["project"]: x for x in json.loads((SITE / "verifiedCommands.json").read_bytes())}
    for label, names in (
        ("expanded", set(d)),
        ("provisional", {k for k, v in d.items() if v["eligibility"] == "eligible"}),
    ):
        group = names & commands.keys()
        ids = {d[k]["repoId"] for k in names if d[k]["repoId"]}
        for key, n in (
            ("name", len(group)),
            ("version", sum(d[k]["version"] == commands[k]["version"] for k in group)),
            ("repository", sum(x["repoId"] in ids for x in linked.values())),
        ):
            add(
                f"overlap.{label}.{key}",
                n,
                len(commands),
                "builds",
                "build-repositories.csv; december.json; dispositions.csv",
                "match " + key + " in " + label,
            )
        add(
            f"stewardship.{label}",
            sum(x["name"] in names for x in study),
            len(study),
            "names",
            "study.json; dispositions.csv",
            "name in " + label,
        )
    for band in sorted({x["band"] for x in study}):
        selected = [x for x in study if x["band"] == band]
        amounts = [x["downloads"] for x in selected]
        for key, n in (("total", sum(amounts)), ("median", median(amounts))):
            add(
                "stewardship." + band + "." + key,
                n,
                len(selected),
                "downloads",
                "study.json",
                key + " by activity interval",
            )
        for label in sorted({x["statement"] for x in study}):
            add(
                "declarations." + band + "." + label,
                sum(x["statement"] == label for x in selected),
                len(selected),
                "projects",
                "study.json",
                "Figure 5 cross-tabulation",
            )
    for label, n in Counter(x["coverage"] for x in study).items():
        add("followup." + label, n, len(study), "projects", "study.json", "coverage status")
    add(
        "followup.limited",
        sum(bool(x["limited"]) for x in study),
        len(study),
        "projects",
        "study.json",
        "any limited source",
    )
    months = rows(root / "pilot60/workshop/project-months.csv")
    add(
        "followup.months",
        len(months),
        len({r["package"] for r in months}),
        "project-months",
        "project-months.csv",
        "all months",
    )
    add(
        "followup.unlinked",
        sum(int(r["unlinked_commits"]) for r in months),
        len(months),
        "commits",
        "project-months.csv",
        "sum unlinked commits",
    )
    yr = [x for x in rows(out / "issue-outcomes.csv") if x["day"] == "365"]
    add(
        "issue.noClosure",
        sum(int(x["issues"]) for x in yr if x["closed"] == "False"),
        yr[0]["denominator"],
        "issues",
        "issue-outcomes.csv",
        "both open states at 365 days",
    )
    repeat = json.loads((run / "validation/ten-repeat.json").read_bytes())["counts"]
    for key, n in repeat.items():
        add(
            "repeated." + key,
            n,
            repeat["streams"] if key == "identical" else repeat["builds"],
            key,
            "ten-repeat.json",
            "verified repeat array counts",
        )
    policy = rows(root / "pilot60/workshop/ai-policy.csv")
    add(
        "policy.additional",
        sum(
            bool(set(r["files"].split("; ")) - set(r["readme"].split("; ")) - {""}) for r in policy
        ),
        len(policy),
        "projects",
        "policy-scope.csv",
        "at least one document beyond root README paths",
    )
    for reason, n in Counter(x["status"] for x in rows(out / "controls.csv")).items():
        add(
            "controls.status." + reason,
            n,
            280,
            "planned cells",
            "controls.csv",
            "count status " + reason,
        )
    audit = rows(run / "review/paired.csv")
    for r in rows(out / "audit-summary.csv"):
        for k in ("agree", "bothEligible", "bothIneligible", "adjudicate"):
            add(
                f"audit.{r['stratum']}.{k}",
                r[k],
                r["sample"],
                "names",
                "audit-summary.csv",
                "count " + k + " by stratum",
            )
    add(
        "audit.agree",
        sum(x["A"] == x["B"] for x in audit),
        len(audit),
        "names",
        "masked-decisions.csv",
        "A = B",
    )
    add(
        "audit.queue",
        sum(x["status"].startswith("human") for x in audit),
        len(audit),
        "names",
        "masked-decisions.csv",
        "disagreement or unresolved",
    )
    supplemental = rows(out / "supplement-reports.csv")
    add(
        "supplement.names",
        len(supplemental),
        len(screen),
        "names",
        "supplement-screen.csv",
        "supplementary match",
    )
    add(
        "supplement.repositories",
        len({x["repoId"] for x in supplemental}),
        len(supplemental),
        "repositories",
        "supplement-reports.csv",
        "distinct repoId",
    )
    inventory = json.loads((run / "evidence/inventory.json").read_bytes())
    launchers = [x for x in inventory.values() if x["completeScript"]]
    add("launchers", len(launchers), len(inventory), "commands", "launchers.json", "completeScript")
    add(
        "binEntries",
        sum(len(x["entries"]) for x in inventory.values()),
        len(inventory),
        "entries",
        "launchers.json",
        "sum binCount",
    )
    for k in ("pathMarker", "dependencyMarker", "javaMarker"):
        add(
            "launcher." + k,
            sum(bool(x[k]) for x in launchers),
            len(launchers),
            "commands",
            "launchers.json",
            "positive line number",
        )
    reports = json.loads((out / "repositories.json").read_bytes())
    py = [x["python"] for x in reports.values() if x["python"]]
    for k in py[0]:
        add(
            "pyproject." + k,
            sum(x[k] for x in py),
            len(py),
            "manifests",
            "repositories.json",
            "count " + k + " in parsed root manifests",
        )
    for r in rows(out / "issue-outcomes.csv"):
        if r["day"] == "365" and r["reply"] == r["closed"] == "False":
            add(
                "issue.neither.percent",
                round(100 * int(r["issues"]) / int(r["denominator"]), 1),
                r["denominator"],
                "percent",
                "issues.csv",
                "100 × neither by 365 days / issues",
                "Paper",
                "one decimal",
            )
    for description, n in Counter(r["reason"] for r in d.values()).items():
        add("reason." + description, n, len(d), "names", "dispositions.csv", "count reason")
    add("lint.files", sum(x["files"] for x in lint), len(lint), "files", "lint.json", "sum files")
    assert len({x["key"] for x in ledger}) == len(ledger)
    table(out / "claims.csv", ledger)
    print(len(ledger), "unique claim keys")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("run", type=Path)
    args = p.parse_args()
    main(args.root, args.run)
