# December 2026 stewardship pilot

`#/study` reads the bundled `web/src/study.json` independently of July’s
`web/public/data/dataset.json`. A software report links to `#/study?tool=…`
only when its GitHub repository URL matches a pilot repository, ignoring case.
The December records use the pilot package name as a route key. Both surveys
retain their own dates, selection rules and denominators.

To reproduce from the frozen pilot, run `python3 web/export_study.py /path/to/pilot60`
from the repository root with Python 3.11 or later and assertions enabled.
The exporter reads CSV files and copies the fictional README and YAML verbatim.
It makes no requests and runs no pilot scripts. The web build needs only the
exported files. The JSON `sha256` keys are input paths relative to `pilot60`,
with `.csv` omitted.

* Figure 1 aggregates `workshop/project-months` in consecutive 12-month blocks.
  Exclusions in `workshop/history-coverage` have null years. The older age-band
  `figure1.csv` is a different analysis.
* Figure 2 uses `workshop/figure2` for the continuous time axis and `maintenance`
  for calendar groups, event sources, limits and downloads.
* Figure 3 checks `issue-sample` against `workshop/figure3` and `response-summary`.
  The issue arrays count neither event, reply only, both, and closure only, in
  that order. Project arrays describe day 365; null means no eligible issues.
* Figure 4 uses `handover-followup` for all 14 indicators. Values 0–3 encode
  found, no match within scope, unclear and unavailable respectively.
* Figure 5 uses `workshop/figure5-evidence` for the reviewed classification and
  pinned README link. The declaration is illustrative and was never assessed.
  The supplementary `workshop/ai-policy` screen records contributor guidance
  separately from agent configuration files. Three searches cover READMEs only.

The prose, tests and denominators are specific to this frozen release. Review
them together before changing inputs. Website tests do not require the pilot.
