# Current website release

### Activity on individual software pages

The December 23 collection uses the same twelve complete UTC months as the
download series (November 2025 through October 2026). The 128 package pages
link to 128 distinct public GitHub repository IDs. Four repository redirects
were reconciled by matching the REST and GraphQL IDs. This descriptive series
is independent of the frozen December 22 stewardship census.

`web/src/trends.json` records monthly counts, pinned default branch revisions
and retrieval times. Commits are dated by committer timestamp and require a
linked non-bot author. Issue replies count qualifying owner, member and
collaborator comments on other people's issues, including older issues updated
in the window. Comments on pull requests are excluded. Each URL counts once;
multiple comments on a single issue are possible. A disabled issue tracker or
incomplete retrieval yields an unavailable series. Absent monthly package rows
are null. Download totals sum observed months and include indirect installations.

The annual view uses the original five publication-aligned years where
available. Issue follow-up uses the separate 650-issue sample and its five
existing milestones. Counts of issues with a reply and issues with a first
closure overlap; the JSON contains the four disjoint outcomes in the order
neither, reply only, both, closure only. Closure is not evidence of resolution.

The site presents the December 2026 stewardship study and command checks only.
`web/src/december.json` contains the verified observations plus project and package
identifiers. The active interface is `web/src/Current.tsx`. `web/site` is Vite’s
only public asset directory. Do not add historical datasets, article PDFs, or
generated views to this directory. The December report has its own figure numbering.

The older pilot was retired from the overview, study navigation, directory,
explorer, methods and downloads. Historical inputs and regression fixtures remain
outside the live build. The following instructions document the earlier release.

## Archived July 2026 usability pilot

`#/usability` and `#/usability?tool=cutadapt` use `web/src/usability.json`.
Figures 6–12 use the frozen July pilot. The supplementary packaging comparisons and
the project index follow the main figures. The December CLI observations and the
December stewardship cohort have separate identities and denominators.

From the Seebot repository root, with Python 3.11+ and assertions enabled:

```sh
python3 web/export_usability.py ../PERSONAL/seebot-census/usability
```

The argument is the local directory containing the frozen CSVs and `snapshot.sha256`.
The exporter reads the corrected July site JSON, verifies its SHA-256, and checks
project, revision, command, installed version, artifact and probe fields before
writing the supplement. An empty artifact digest for scanpy-scripts remains unknown.
The JSON includes input digests, source references and original probe identifiers.
The exporter performs no collection, imports no study scripts and runs no surveyed tools.

- `resources` is checked against repository observations for 70 projects.
- `errors` supplies column order for the 45 tools with four completed outcomes.
  The full sample retains incomplete and inapplicable outcomes separately.
- `python-plan`, `python`, `python-versions` and `python-commands` identify
  the 21 Python projects, including nested and Conda declarations. The 15 literal
  mappings define the console subset. Only completed probes enter each denominator.
  Version string containment cannot demonstrate exact version agreement.
- `python-conventions` and `conventions-evidence` supply eight static indicators.
  `conventions-display` sets the direction of the descriptive rows. The July diagnostic
  panel reports coverage only: no saved streams could be authenticated against the original run.
- `cli-features`, `cli-projects` and `seemann` retain denominator checks. The Python
  overview separates environment inventory from runtime evidence. The lint analysis
  counts zero rule findings in 15 paired reports and configuration in 21 repositories.
- The PDF at `public/figures-6-12.pdf` is the approved paper snapshot. The live site
  reports subsequent measurements separately. Never overwrite July observations with
  new probes or publish raw streams.

Review the captions, tests and denominators together before updating evidence.
Run `make check` from the repository root. To regenerate only the July study
screenshots after building, run `SEEBOT_SHOTS=review-screenshots npm run test:layout -- -g 'July usability'`
from `web/`.

## 23 December 2026 command discovery

The follow-up checked 70 primary executables on isolated Linux x86-64 workers with
no external network, no input files, empty stdin, read-only package environments
and a fresh temporary workspace per probe. The July package name, version and build
were required. Where a July artifact digest was unavailable (two projects), an
identical Pixi lock was required instead. In total, 49 locks matched July.

The runner repeated the primary help invocation, available completed version
invocations and eligible no-argument invocations, and supplied the same unknown
option to each primary executable. The help limit was 60 seconds; other probes
had 30 seconds. The original input-file suite was outside this follow-up.
Output was capped at 1 MiB per stream. All 528 saved streams were checked against
their byte lengths and SHA-256 digests. Six probes affected by the read-only
installation and three timeouts were excluded from the 255 interpretable probes.
The CLI remained available for ITSxpress despite an optional plugin warning.

The terminal screen searches combined streams case-insensitively for English
usage or synopsis headings at line starts, example headings, the word default
or defaults, HTTP(S) addresses and citation keywords. Version detection is a
substring match. Python markers are limited to the 21 primarily Python projects;
suppression of warnings and alternative diagnostic formats can affect detection.
`src/refresh.json` contains per-run observations, digests and statuses. It contains
no raw terminal output. The July views and project labels are unchanged.
