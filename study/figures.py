"""Recreate publication graphics from the study tables. No external chart sources."""

import csv
import json
import sys
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.ticker import StrMethodFormatter


def rows(path):
    with path.open() as stream:
        return list(csv.DictReader(stream))


mpl.rcParams.update(
    {
        "font.size": 11,
        "svg.fonttype": "none",
        "svg.hashsalt": "seebot",
        "axes.spines.right": False,
        "axes.spines.top": False,
        "axes.edgecolor": "#81919c",
        "text.color": "#142b36",
        "axes.labelcolor": "#263b47",
        "axes.axisbelow": True,
        "xtick.color": "#334653",
        "ytick.color": "#334653",
    }
)
INK, TEAL, GOLD, PALE = "#254563", "#087b76", "#c27c21", "#cfdae0"
run = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
out = run / "analysis" if (run / "analysis").exists() else run
SITE = Path(__file__).resolve().parents[1] / "web/src" if out != run else run
dest = run / "paper/figures" if out != run else run / "regenerated"
dest.mkdir(exist_ok=True)
projects = json.loads((SITE / "study.json").read_bytes())["projects"]


def save(fig, name):
    for ext in ["svg", "png", "pdf"]:
        metadata = (
            {"Date": None} if ext == "svg" else {"CreationDate": None} if ext == "pdf" else {}
        )
        fig.savefig(
            dest / f"{name}.{ext}", dpi=220, bbox_inches="tight", pad_inches=0.13, metadata=metadata
        )
    plt.close(fig)


def horiz(name, labels, vals, denom, height=3.4):
    fig, ax = plt.subplots(figsize=(8.4, height))
    pos = np.arange(len(vals))
    pct = np.array(vals) * 100 / np.array(denom)
    ax.barh(pos, 100, color="#edf1f3", height=0.62)
    ax.barh(pos, pct, color=TEAL, height=0.62)
    for i, (n, d) in enumerate(zip(vals, denom, strict=True)):
        ax.text(102, i, f"{n:,}/{d:,}", va="center", fontsize=10)
    ax.set(
        yticks=pos, yticklabels=labels, xlim=(0, 100), xlabel="Share of assessed observations (%)"
    )
    ax.invert_yaxis()
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0, pad=9)
    save(fig, name)


def stacked(name, labels, values, colors, legend, xlabel, height):
    fig, ax = plt.subplots(figsize=(8.5, height))
    y = np.arange(len(labels))
    left = np.zeros(len(labels))
    for numbers, color, title in zip(values, colors, legend, strict=True):
        ax.barh(y, numbers, left=left, label=title, height=0.68, color=color)
        for i, n in enumerate(numbers):
            if n > max(np.array(values).sum(axis=0)) * 0.046:
                ax.text(
                    left[i] + n / 2,
                    i,
                    str(n),
                    ha="center",
                    va="center",
                    fontsize=9,
                    color="white" if color in (INK, TEAL) else "#102330",
                )
        left += numbers
    ax.set(yticks=y, yticklabels=labels, xlabel=xlabel, xlim=(0, max(left)))
    ax.invert_yaxis()
    ax.legend(frameon=False, ncols=2, loc="lower left", bbox_to_anchor=(0, 1.01), fontsize=10)
    save(fig, name)


year = rows(out / "publication-years.csv")
fig, axes = plt.subplots(1, 2, figsize=(8.5, 3.5))
for ax, kind in zip(axes, ["commits", "replies"], strict=True):
    x = np.arange(1, 6)
    vals = [int(r[kind]) for r in year]
    ax.bar(x, vals, color=INK if kind == "commits" else TEAL, width=0.65)
    ax.set(
        xticks=x,
        ylim=(0, 2600),
        ylabel="Commits" if kind == "commits" else "Issue replies",
        xlabel="Year from publication month",
    )
    ax.grid(axis="y", color="#e1e8ed")
    for i, n in zip(x, vals, strict=True):
        ax.text(i, n + 70, f"{n:,}", ha="center", fontsize=10)
fig.tight_layout()
save(fig, "1")
fig, ax = plt.subplots(figsize=(8.2, 3.7))
ax.scatter(
    [p["months"] for p in projects],
    [p["downloads"] for p in projects],
    s=33,
    color=TEAL,
    alpha=0.78,
    edgecolors="white",
    linewidths=0.5,
)
ax.set(
    yscale="log",
    xlim=(-8, max(p["months"] for p in projects) + 8),
    xlabel="Months since last observed activity",
    ylabel="Recorded downloads (log scale)",
)
ax.yaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))
ax.grid(color="#e1e8ed")
save(fig, "2")
outcomes = rows(out / "issue-outcomes.csv")
stacked(
    "3",
    [f"{r['day']} days" for r in outcomes[::4]],
    [[int(r["issues"]) for r in outcomes[i::4]] for i in range(4)],
    [PALE, TEAL, INK, GOLD],
    ["Neither", "Reply only", "Both", "Closure only"],
    "External user issues",
    3.5,
)
handover = rows(out / "handover.csv")
stacked(
    "4",
    [
        "README",
        "Installation",
        "Source build",
        "Dependencies",
        "Test command",
        "Tests",
        "Example input",
        "Expected results",
        "Continuous integration",
        "Contribution guide",
        "Release instructions",
        "Licence",
        "Support channel",
        "CLI usage",
    ],
    [[int(r[k]) for r in handover] for k in ("present", "absent", "unclear", "unavailable")],
    [TEAL, PALE, GOLD, INK],
    ["Match", "No match after search", "Unclear", "Unavailable"],
    "Repositories",
    6,
)
bands = ["Under 1 year", "1 to <2 years", "2 to <5 years", "5+ years"]
statuses = [
    "Active development",
    "Sporadic maintenance",
    "Maintainer named only",
    "No statement found",
]
fig, ax = plt.subplots(figsize=(8.4, 3))
counts = np.array(
    [
        [sum(x["statement"] == s and x["band"] == b for x in projects) for b in bands]
        for s in statuses
    ]
)
ax.imshow(counts, cmap="Blues", aspect="auto", vmin=0, vmax=21)
for (i, j), v in np.ndenumerate(counts):
    ax.text(j, i, str(v), ha="center", va="center", color="white" if v >= 11 else INK)
ax.set(
    xticks=range(4),
    xticklabels=bands,
    yticks=range(4),
    yticklabels=statuses,
    xlabel="Time since last observed activity",
)
save(fig, "5")
cap = [x for x in rows(out / "capabilities.csv") if x["language"] == "all"]
for label, data, names, height in [
    (
        "6",
        cap[8:],
        [
            "Usage heading",
            "Options heading",
            "Example heading",
            "Defaults",
            "Web address",
            "Citation term",
            "Input term",
            "Output term",
            "Quiet switch",
            "Verbose switch",
        ],
        4.8,
    ),
    (
        "7",
        cap[:5],
        [
            "Help keyword",
            "Help exit zero",
            "Version string",
            "Unknown option: nonzero",
            "No arguments: output",
        ],
        3,
    ),
    (
        "8",
        cap[5:8],
        [
            "Help: no deprecation warning",
            "Unknown option: no traceback",
            "No arguments: no traceback",
        ],
        2.1,
    ),
]:
    horiz(
        label, names, [int(x["positive"]) for x in data], [int(x["assessed"]) for x in data], height
    )
matched = [r for r in rows(out / "control-summary.csv") if r["subset"] == "matched"]
horiz(
    "9",
    ["Missing path", "Zero bytes", "Punctuation", "JSON object"],
    [int(r["nonzero"]) for r in matched],
    [int(r["assessed"]) for r in matched],
    2.5,
)
docs = rows(out / "document-summary.csv")[:10]
horiz(
    "10",
    [
        "Installation",
        "Usage or example",
        "Citation",
        "Help switch",
        "Version switch",
        "Output example",
        "Source setup",
        "Test command",
        "Documentation link",
        "AI term",
    ],
    [int(r["yes"]) for r in docs],
    [int(r["assessed"]) for r in docs],
    4.7,
)
print("Figures 1–10:", len(list(dest.glob("*.svg"))), "vector files")
