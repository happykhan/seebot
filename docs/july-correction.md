# Reporting correction · 22 December 2026

The [original 1 July 2026 snapshot](https://github.com/happykhan/seebot/blob/29e15ec488f00488e53d007204e1e1988d134995/web/public/data/dataset.json)
summarised 58 unexecuted checks across 23 tools as passing. The probe records were correct.
The corrected download changes those contract summaries and the corresponding five
robustness totals. No underlying observations, labels or evidence were replaced.

Rebuild from the repository root with `uv run seebot report build --evidence-base "$(mktemp -d)"`.
The empty excerpt directory reproduces the published release's omission of raw
console streams, independently of which local pilot files happen to exist. The
evidence paths and observed fields remain available. `npm run build` in `web/`
generates the versioned site views. `web/src/coverage.test.ts` compares every
scenario with its probe statuses and filtered tool IDs.

| Scenario | Old pass | Corrected pass | Failed / completed | Not run | Inapplicable |
|---|---:|---:|---:|---:|---:|
| Missing input | 47 | 39 | 7/46 | 8 | 16 |
| Zero-byte input | 36 | 27 | 19/46 | 9 | 15 |
| Valid input with no records | 38 | 15 | 15/30 | 23 | 17 |
| Malformed input | 29 | 20 | 26/46 | 9 | 15 |
| Wrong format | 20 | 11 | 35/46 | 9 | 15 |

One unit is a tool and a check. Count only passes and failures in the completed
denominator. Retain the original precedence of error, untestable and failure,
followed by not run and all-inapplicable. Passing requires an explicit pass and
no other applicable outcome. Inspect the probe list for mixed outcomes.

Of 70 projects, 60 have a recorded failure (27 also have untestable or unexecuted
checks). The other ten have incomplete evidence. Only 59 have a version contract:
ANARCI, cyvcf2, DendroPy, HH-suite, IGV Reports, Infernal, PeptideShaker, Picard,
RGI, SearchGUI and Seqtk lack a row. Missing rows are neither inapplicable nor
failed. The ten pilot tools have no retained source snapshots. Their reports
disclose that gap; no source values have been imputed.

Repository practice counts indicate detection. Commit and release recency describe
activity. Dependency coverage distinguishes 32 runtime scans (14 without returned
advisories), 18 inventories and 20 unsupported inputs. The latter two categories
cannot establish advisory absence.

Source views require an observed field and, for ratios, a valid denominator.
Annual summaries use one selected language component per project. Matched
summaries restrict membership to tools measured in every displayed year.
Analyzer rates are individual observations grouped by language and analyzer.
Version and configuration equivalence cannot be assumed, so no pooled comparison
or ranking is offered. The original JSON retains all measurement records.
