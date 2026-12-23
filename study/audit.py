"""Summarize two masked automated reviews. Do not adjudicate disputed judgments."""

import json
import sys
from collections import Counter
from pathlib import Path

from reconcile import index, table

run = Path(sys.argv[1])
review = run / "review"
frame = index(run / "analysis/frame-review.csv")
masked = json.loads((review / "masked.json").read_bytes())
names = {r["package"] for r in masked}
assert len(names) == 360
labels = ["eligible", "ineligible", "unresolved"]
votes = []
for reviewer in ("a", "b"):
    data = json.loads((review / (reviewer + ".json")).read_bytes())
    lookup = {r["package"]: r["eligibility"] for r in data}
    assert len(data) == 360 and lookup.keys() == names and set(lookup.values()) == set(labels)
    votes.append(lookup)
strata = Counter(r["stratum"] for r in frame.values())
assert len(strata) == 6
records = []
for k in sorted(names):
    a, b = [v[k] for v in votes]
    records.append(
        dict(
            package=k,
            stratum=frame[k]["stratum"],
            A=a,
            B=b,
            status="human adjudication needed"
            if a != b or a == "unresolved"
            else "provisional agreement",
        )
    )
table(review / "paired.csv", records)
table(review / "human-queue.csv", [r for r in records if r["status"].startswith("human")])
summary = []
for group, n in sorted(strata.items()):
    g = [r for r in records if r["stratum"] == group]
    assert len(g) == 60
    counts = Counter((r["A"], r["B"]) for r in g)
    summary.append(
        dict(
            stratum=group,
            names=n,
            sample=len(g),
            agree=sum(counts[x, x] for x in labels),
            bothEligible=counts["eligible", "eligible"],
            bothIneligible=counts["ineligible", "ineligible"],
            adjudicate=sum(x["status"].startswith("human") for x in g),
            **{f"A_{a}_B_{b}": counts[a, b] for a in labels for b in labels},
        )
    )
table(run / "analysis/audit-summary.csv", summary)
print(
    [
        (r["stratum"], r["agree"], r["bothEligible"], r["bothIneligible"], r["adjudicate"])
        for r in summary
    ]
)
print("same", sum(r["agree"] for r in summary), "queue", sum(r["adjudicate"] for r in summary))
