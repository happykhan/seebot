# Command evidence on the public site

The production build uses Python 3 and the standard library to run
`command_records.py`. It verifies the published `site/scale/usability.zip`
manifest, reconciles the included names against `src/censusIndex.json` and
checks the assessed, positive and scope counts for all 87 criteria.

`scale/commands.json` contains `builds`, `controls` and `sources`.
It replaces the former array of 70 original installations. Each included
package also has a `scale/reports/{package}.json` download with separate
`catalogue` and `study` objects. The dated catalogue files are unchanged.

- `builds` includes 1,319 target builds (`tableBuild` equals `"True"`) and
  15 additional builds. Filter `installation` to `PROBED` for 675 builds
  of 666 packages. Join records on both `package` and `artifact` (SHA-256).
  Nine names have two tested builds. Download totals belong to package names.
- `attempts` records the invocation, phase, exit, stream sizes and hashes.
  `calls` separates the two standard help switches for exit and stdout
  counts. Five builds have interpretable observations of both switches.
  `checks` uses the Figure 7 standard version criterion, Figure 8 combined
  help marker and Figure 9 matched file criteria. The `bare` check means
  output without arguments; `bareTrace` means no Python traceback in that
  response. Only `YES` and `NO` enter assessed counts.
- `controls` contains the four matched scenarios for 17 commands.
  `sources` contains the three comparable Python source checks for the
  selected revisions. Source results are independent of installed builds.
- `site/scale/help-markers.csv` was generated offline using
  `python3 -I -B screen_help.py PATH_TO_RETAINED_DELIVERY` against private
  retained streams. The script checks each original record and stream digest,
  strips ANSI colour codes and applies the original literal patterns to
  readable output with a help keyword. Of 602 original attempts, 40 had
  measurement errors and four lacked a qualifying response. A blank marker
  is unassessed. Deprecation warnings use all interpretable original help
  responses, regardless of the help keyword. The diagnostic charts restrict
  the population to Python-leading repositories.

`python3 -I -B maintenance_records.py` derives the five issue deadlines
from the maintenance archive and checks each total against Figure 3.
The public site retains supplementary individual installation details and
the broader download catalogue for provenance. Neither defines the study
population for command charts.
