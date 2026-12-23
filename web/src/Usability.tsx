import { useEffect } from 'react'
import { statuses, useParams } from './common'
import { Table } from './Study'
import data from './usability.json'
import download from './usability.json?url'
import refresh from './refresh.json'
import refreshDownload from './refresh.json?url'
import './usability.css'

const { common, python, resources, conventionDisplay } = data
type Tool = (typeof common)[number]
type Python = (typeof python)[number]
const matched = common.filter((p) => p.column).sort((a, b) => a.column! - b.column!)
const mapped = python.filter((p) => p.command.target)
const scenarios = ['Missing file', 'Zero-byte file', 'Malformed data', 'Wrong format']
const declarations = {
  version: 'Package version',
  scripts: 'Script registration',
  dependencies: 'Dependency list',
  constraint: 'Interpreter constraint',
  extras: 'Optional groups (including development and CI)',
}
const fields = Object.keys(declarations) as (keyof typeof declarations)[]
const label = (s: string) =>
  s === 'NO MATCHING PROBE' ? 'No matching probe' : (statuses[s as keyof typeof statuses] ?? s)
const record = (id: string) => `#/usability?tool=${encodeURIComponent(id)}`
const link = (i: number) => `#/usability?section=${i + 1}`

type Count = [string, number, number]
function Plot({ rows, title }: { rows: Count[]; title: string }) {
  return (
    <table className="u-plot" aria-label={title}>
      <tbody>
        {rows.map(([name, n, total]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td aria-hidden="true">
              <div>
                <span style={{ width: `${(100 * n) / total}%` }} />
              </div>
            </td>
            <td>
              {n} / {total}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Documentation() {
  return (
    <figure>
      <Plot
        title="Projects with each resource"
        rows={resources.map((item) => [
          item,
          common.filter((p) => p.found.includes(item)).length,
          common.length,
        ])}
      />
      <figcaption>
        Projects with each resource at the July revision. A documentation path identifies a
        location. The screen did not evaluate its contents or cover every external manual. Release
        tags come from the latest recorded repository release.
      </figcaption>
    </figure>
  )
}

function Interface() {
  return (
    <>
      <p>
        All 70 help commands returned a help-related keyword. Eight returned a nonzero exit code.
        Only 54 repositories contained both installation instructions and a usage example.
      </p>
      <figure className="u-dots">
        {[...new Set(data.cli.map((r) => r.group))].map((group) => (
          <div key={group}>
            <h3>{group}</h3>
            <Plot
              title={group}
              rows={data.cli
                .filter((r) => r.group === group)
                .map((r) => [r.feature, Number(r.observed), Number(r.assessed)])}
            />
          </div>
        ))}
        <figcaption>
          Each dot shows the proportion among assessed primary commands or repositories. Keyword and
          version string matches cannot establish that the instructions are sufficient or that the
          exact version was reported. Full error checks also assess diagnostics and crash markers.
        </figcaption>
      </figure>
    </>
  )
}

function Recommendations() {
  return (
    <>
      <p>
        We compared the recorded invocations with{' '}
        <a href="https://doi.org/10.1186/2047-217X-2-15">Seemann’s ten recommendations (2013)</a>.
        Seven had at least one measurable indicator. Alternative invocations leave support for
        untested switches unknown.
      </p>
      <table className="u-seemann" aria-label="Seemann recommendations and pilot evidence">
        <thead>
          <tr>
            <th>Recommendation and pilot indicator</th>
            <th>Observed</th>
          </tr>
        </thead>
        <tbody>
          {data.recommendations.map((r) => (
            <tr key={r.number}>
              <th scope="row">
                {r.number}. {r.recommendation}
                <small>{r.indicator}</small>
              </th>
              <td>{r.assessed ? `${r.observed} / ${r.assessed}` : 'Unassessed'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="caption">
        These indicators cover specific behaviours. A Java launcher may be supplied by Bioconda.
        Adapted from Seemann, GigaScience 2:15,{' '}
        <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>.
      </p>
    </>
  )
}

function Overview() {
  const rows = data.overview
  const count = (k: keyof (typeof rows)[number]) => rows.filter((r) => r[k]).length
  const m = data.coverage
  return (
    <>
      <p>
        Twenty projects declared a package version. Three environment inventories contained Python
        3.8 or 3.9, both past end of life by July 2026.
      </p>
      <h3>A. Packaging conventions</h3>
      <Plot
        title="Python packaging conventions"
        rows={[
          ['Package version declared', count('version_source'), rows.length],
          ['Literal console entry point', count('entry'), rows.length],
          ['Interpreter constraint', count('python_constraint'), rows.length],
          ['Root pyproject.toml', rows.filter((r) => r.root_toml === 'True').length, rows.length],
          ['Explicit build backend', count('backend'), rows.length],
        ]}
      />
      <p className="caption">
        Constraints include one Conda recipe and one nested web application.
      </p>
      <h3>B. Python versions in environment inventories</h3>
      <dl className="u-inventory">
        {['3.8', '3.9', '3.10', '3.11', '3.12', '3.13', '3.14'].map((v) => {
          const n = rows.filter((r) => r.python_inventory.startsWith(v + '.')).length
          return (
            <div key={v}>
              <dt>{v}</dt>
              <dd>
                <span style={{ height: `${n * 8}px` }} />
                {n}
              </dd>
            </div>
          )
        })}
      </dl>
      <p className="caption">
        Projects by interpreter series. Inventories may differ from the environments used for
        command checks.
      </p>
      <h3>C. Dependency declarations</h3>
      <Plot
        title="Dependency declarations"
        rows={[
          ['Dependency list in any file', count('dependencies'), rows.length],
          [
            'Installer dependency metadata',
            rows.filter((r) =>
              ['setup.py', 'src/python/setup.py', 'setup.cfg', 'pyproject.toml'].includes(
                r.dependencies,
              ),
            ).length,
            rows.length,
          ],
          [
            'Optional dependency groups',
            count('feature_extras') + count('development_only'),
            rows.length,
          ],
          ['User-facing extras', count('feature_extras'), rows.length],
        ]}
      />
      <p className="caption">
        Three projects listed only development, testing or continuous integration dependencies in
        optional groups.
      </p>
      <h3>D. Diagnostic evidence</h3>
      <Table
        label="Diagnostic evidence by probe"
        columns={['Probe coverage', 'Traceback', 'Warning']}
        rows={[
          ['Eligible probes', ...m.map(([a, b]) => String(a + b))],
          ['Output unavailable', ...m.map(([a]) => String(a))],
          ['Run identity unverified', ...m.map(([, b]) => String(b))],
          ['Verified output', '0', '0'],
        ]}
      />
      <p className="caption">
        The July streams could not be verified against the original runs. Traceback and warning
        frequencies remain unknown.
      </p>
    </>
  )
}

function Errors() {
  return (
    <>
      <p>
        Of 70 tools, 45 completed all four checks. Within this group, 38 met the requirements for a
        missing file and 11 for a file in the wrong biological format.
      </p>
      <figure>
        <div className="u-matrix" aria-hidden="true">
          {scenarios.map((name, i) => (
            <div key={name}>
              <span>{name}</span>
              <div>
                {matched.map((p) => (
                  <i key={p.id} className={p.results[i]} />
                ))}
              </div>
              <b>
                {matched.filter((p) => p.results[i] === 'PASS').length} / {matched.length}
              </b>
            </div>
          ))}
        </div>
        <figcaption>
          Each column represents the same tool across scenarios, grouped by outcome pattern. Solid
          marks indicate requirements met; marks with a dash indicate at least one unmet
          requirement. A failed check alone cannot establish a crash or traceback.
        </figcaption>
        <Table
          label="Matched and full cohort coverage"
          columns={['Scenario', 'Met / matched', 'Met / completed', 'Not run', 'Inapplicable']}
          rows={scenarios.map((name, i) => {
            const results = common.map((p) => p.results[i])
            const count = (s: string) => results.filter((r) => r === s).length
            return [
              name,
              `${matched.filter((p) => p.results[i] === 'PASS').length} / ${matched.length}`,
              `${count('PASS')} / ${count('PASS') + count('FAIL')}`,
              count('NOT_RUN'),
              count('NOT_APPLICABLE'),
            ]
          })}
        />
      </figure>
      <p className="caption">
        The full cohort denominator varies by applicability and completion. A valid input with zero
        records requires a valid empty result and is assessed separately in{' '}
        <a href="#/explore">Explore</a>.
      </p>
      <details>
        <summary>Matched outcomes by column and tool</summary>
        <Table
          label="Matched outcomes"
          columns={['Column · tool', ...scenarios]}
          rows={matched.map((p) => [`${p.column} · ${p.name}`, ...p.results.map(label)])}
        />
      </details>
    </>
  )
}

function Packaging() {
  const groups = ['True', 'False'].map((flag) => python.filter((p) => p.package.root_toml === flag))
  return (
    <>
      <p>
        The Python supplement covers the 21 projects classified as primarily Python. Eleven had a
        root <code>pyproject.toml</code>. We counted declarations across reviewed formats, including
        nested components and upstream Conda recipes.
      </p>
      <figure>
        <div className="u-panels">
          <div>
            <h3>A. Packaging files</h3>
            <Plot
              title="Projects by file type"
              rows={[
                'setup.py',
                'pyproject.toml',
                'requirements.txt',
                'setup.cfg',
                'meta.yaml',
              ].map((file) => [
                file,
                python.filter((p) =>
                  p.package.manifests.split('; ').some((path) => path.split('/').pop() === file),
                ).length,
                python.length,
              ])}
            />
          </div>
          <div>
            <h3>B. Declarations by root file</h3>
            <table aria-label="Declarations by presence of root pyproject.toml">
              <thead>
                <tr>
                  <th scope="col">Declaration</th>
                  <th scope="col">With</th>
                  <th scope="col">Without</th>
                </tr>
              </thead>
              <tbody>
                {fields.map((k) => (
                  <tr key={k}>
                    <th scope="row">{declarations[k]}</th>
                    {groups.map((group, i) => (
                      <td key={i}>
                        {group.filter((p) => p.package[k]).length} / {group.length}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <figcaption>
          File types overlap. “With” and “Without” refer only to a root <code>pyproject.toml</code>.
          The 19 dependency lists include a standalone requirements file. Seven projects declared
          optional groups; three had only development or CI extras. Separate documentation, test and
          CI environments were excluded. Declarations may be dynamic and cannot establish successful
          installation.
        </figcaption>
      </figure>
    </>
  )
}

function Interpreter() {
  return (
    <>
      <p>
        The 15 constraints include one found only in a Conda recipe and one in a nested web
        application. For six projects the interpreter requirement remains unknown. The strict lower
        bound <code>&gt;3.8</code> excludes 3.8.0; <code>≥3.8</code> includes it.
      </p>
      <Table
        label="Interpreter constraints by metadata source"
        columns={[
          'Constraint',
          'pyproject.toml',
          'setup.py or .cfg',
          'Conda recipe',
          'No source',
          'Total',
        ]}
        rows={['>=3', '>=3.6', '>=3.7', '>3.8', '>=3.8', '>=3.9', '>=3.10', '>=3.11', ''].map(
          (value) => {
            const group = python.filter(
              (p) => (p.package.constraint === '>=3.0' ? '>=3' : p.package.constraint) === value,
            )
            const count = (pattern: RegExp) =>
              group.filter((p) => pattern.test(p.package.constraint_source)).length
            return [
              value === '>=3' ? '≥3 or ≥3.0' : value.replace('>=', '≥') || 'Unknown',
              count(/pyproject\.toml$/),
              count(/setup\.(py|cfg)$/),
              count(/meta\.yaml$/),
              count(/^$/),
              group.length,
            ]
          },
        )}
      />
      <p className="caption">
        Each declaration admitted at least one of CPython 3.10.0 through 3.14.0, the initial
        releases of the five series supported in July 2026. Compatibility was not tested.
      </p>
    </>
  )
}

function Console() {
  const rows: Count[] = []
  for (const flag of ['help', 'version'] as const) {
    const done = mapped.map((p) => p.command).filter((c) => ['PASS', 'FAIL'].includes(c[flag]))
    const met = done.filter((c) => c[flag] === 'PASS')
    rows.push(
      [
        flag === 'help' ? 'Help requirements met' : 'Artifact version substring detected',
        met.length,
        done.length,
      ],
      [
        `--${flag} met, stdout only`,
        met.filter((c) => Number(c[`${flag}_stdout`]) > 0 && c[`${flag}_stderr`] === '0').length,
        done.length,
      ],
    )
  }
  return (
    <>
      <p>
        We matched 15 primary command names to literal Python callable declarations. This criterion
        excludes a generated mapping. Other launch mechanisms may exist. For these 15 commands we
        examined the recorded invocations of <code>--help</code> and <code>--version</code>.
      </p>
      <figure>
        <h3>A. Static declarations</h3>
        <Plot
          title="Packaging and command mapping"
          rows={[
            ['Package version', python.filter((p) => p.package.version).length, python.length],
            ['Python constraint', python.filter((p) => p.package.constraint).length, python.length],
            ['Mapped primary command', mapped.length, python.length],
            [
              'Build backend in pyproject.toml',
              python.filter((p) => p.command.backend).length,
              python.length,
            ],
          ]}
        />
        <h3>B. Completed probes of mapped commands</h3>
        <Plot title="Mapped command results" rows={rows} />
        <figcaption>
          Three mapped commands lacked a matching version probe and one timed out. “stdout only”
          requires a met contract, positive standard output bytes and zero standard error bytes.
          Stream placement is descriptive. The version check detects the audited artifact version
          string as a substring. It cannot establish exact version agreement.
        </figcaption>
      </figure>
    </>
  )
}

function Conventions() {
  return (
    <>
      <p>
        These observations describe the files screened. “Yes” means the statement holds within that
        scope. “Unknown” includes ambiguous CI bindings and unmapped entry modules.
      </p>
      <table className="u-states" aria-label="Python repository conventions">
        <thead>
          <tr>
            {['Static indicator', 'Yes', 'No', 'Unknown'].map((s) => (
              <th key={s} scope="col">
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {conventionDisplay.map((c) => (
            <tr key={c.indicator}>
              <th scope="row">{c.indicator}</th>
              <td>{c.yes}</td>
              <td>{c.no}</td>
              <td>{c.unknown}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="caption">
        Each row covers 21 projects. Only 15 modules could be screened for a direct, unguarded call.
        CI configuration cannot demonstrate successful testing, and installer strings cannot
        establish runtime behaviour.
      </p>
      <details>
        <summary>Static screening methods and limits</summary>
        <p>
          The review screened conventional test paths for test functions, excluding identified
          templates, bundled Azimuth tests and skipped files. Two GitHub Actions matrices had
          uncertain links between interpreter selection and test execution.
        </p>
        <p>
          The source screen covered files up to 2 MiB, excluding conventional documentation,
          example, test and build paths. In mapped modules it examined direct module-level
          expressions or assignments calling main, run, cli, parse_args or parse_known_args.
          Indirect effects and import safety remain unknown.
        </p>
      </details>
    </>
  )
}

function Refresh() {
  type Probe = (typeof refresh)[number]['probes'][number]
  const measurements = refresh.flatMap<Probe>((r) => r.probes)
  const completed = measurements.filter((p) => p.status === 'OBSERVED')
  const matching = refresh.filter((r) => r.matching_july_lock).length
  const screens = refresh.filter((r) => r.help_markers.usage_heading !== null)
  const pyProbes = refresh
    .filter((r) => python.some((p) => p.id === r.project))
    .flatMap<Probe>((r) => r.probes)
    .filter((p) => p.status === 'OBSERVED')
  const metric = (
    title: string,
    probe: string,
    check: (p: (typeof completed)[number]) => boolean,
    source = completed,
  ): Count => {
    const assessed = source.filter((p) => p.probe === probe)
    return [title, assessed.filter(check).length, assessed.length]
  }
  return (
    <>
      <p>
        We repeated command discovery on {refresh.length} primary executables using the July package
        builds. {matching} installations also matched the original dependency lock. These
        measurements are separate from Figures 6–12 and the July project results.
      </p>
      <h3>Command behaviour</h3>
      <Plot
        title="Repeat command checks"
        rows={[
          metric('Help keyword in output', 'help', (p) => p.help_keyword),
          metric('Help returned exit code zero', 'help', (p) => p.exit === 0),
          metric('Artifact version string detected', 'version', (p) => p.version_string),
          metric('Unknown option returned a nonzero exit', 'invalid', (p) => p.exit !== 0),
          metric(
            'Python: no deprecation warning detected in help',
            'help',
            (p) => !p.deprecation,
            pyProbes,
          ),
          metric(
            'Python: no traceback detected with unknown option',
            'invalid',
            (p) => !p.traceback,
            pyProbes,
          ),
        ]}
      />
      <h3>Information in terminal help</h3>
      <Plot
        title="Help text markers"
        rows={[
          [
            'Usage or synopsis heading',
            screens.filter((r) => r.help_markers.usage_heading).length,
            screens.length,
          ],
          [
            'Example heading',
            screens.filter((r) => r.help_markers.example_heading).length,
            screens.length,
          ],
          [
            'Mention of defaults',
            screens.filter((r) => r.help_markers.default_marker).length,
            screens.length,
          ],
          ['Web address', screens.filter((r) => r.help_markers.url).length, screens.length],
          [
            'Citation keyword',
            screens.filter((r) => r.help_markers.citation_marker).length,
            screens.length,
          ],
        ]}
      />
      <p className="caption">
        These are literal text matches. Examples may appear without a heading. A marker can be
        absent even when another error occurs.
      </p>
      <p className="caption">
        {completed.length} of {measurements.length} probes had interpretable output, including
        no-argument checks. Three timed out. We excluded probes affected by read-only installation
        paths in PeptideShaker and SearchGUI. We used a common unknown option without input files.
        Figure 9’s input scenarios remain July observations.{' '}
        <a href={refreshDownload} download="seebot-cli-refresh.json">
          Download observations and hashes
        </a>
        .
      </p>
    </>
  )
}

function Records() {
  return (
    <>
      <p>
        Select a July project for resource detections, input outcomes and any Python evidence.{' '}
        <a href={download} download="usability.json">
          Download observations and input hashes (JSON)
        </a>
        .
      </p>
      <ul className="u-list">
        {common.map((p) => (
          <li key={p.id}>
            <a href={record(p.id)}>{p.name}</a>
            {python.some((py) => py.id === p.id) && ' · Python'}
          </li>
        ))}
      </ul>
    </>
  )
}

function PythonRecord({ p }: { p: Python }) {
  const { package: pkg, command: c } = p
  return (
    <>
      <h2>Python declarations and primary command</h2>
      <p>
        <a href={pkg.url}>Repository revision {pkg.revision.slice(0, 10)}</a> · Installed version{' '}
        {c.installed} · <code>{c.command}</code>
      </p>
      <dl>
        {fields.map((k) => (
          <div key={k}>
            <dt>{declarations[k]}</dt>
            <dd>
              {pkg[k] || 'No declaration found'} {k === 'constraint' && pkg.constraint_source}
            </dd>
          </div>
        ))}
        <div>
          <dt>Mapped callable</dt>
          <dd>
            {c.target || 'No explicit mapping'} {c.source}
          </dd>
        </div>
        <div>
          <dt>Build backend</dt>
          <dd>{c.backend || 'No match'}</dd>
        </div>
        <div>
          <dt>Artifact SHA-256</dt>
          <dd>
            <code>{p.artifact || 'Unknown'}</code>
          </dd>
        </div>
      </dl>
      <Table
        label="Primary command probes"
        columns={['Option', 'Contract', 'stdout bytes', 'stderr bytes']}
        rows={(['help', 'version'] as const).map((flag) => [
          '--' + flag,
          label(c[flag]),
          c[`${flag}_stdout`] || 'Unknown',
          c[`${flag}_stderr`] || 'Unknown',
        ])}
      />
      <p className="caption">
        The version check searches for the artifact version as a substring. It cannot establish
        exact agreement. Tracebacks and deprecation warnings remain unknown because no saved streams
        matched the original run.
      </p>
      <h2>Static Python indicators</h2>
      <p className="caption">
        Results apply within the reviewed scope only.{' '}
        <a href={link(5)}>Screening methods and limits</a>
      </p>
      <dl>
        {p.checks.slice(0, 8).map((r, i) => (
          <div key={r.check}>
            <dt>{conventionDisplay[i].indicator}</dt>
            <dd>
              {r.result === 'Unknown'
                ? 'Unknown'
                : r.result === conventionDisplay[i].yes_state
                  ? 'Yes'
                  : 'No'}
              {r.reference && ` · ${r.reference}`}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function Lint() {
  return (
    <figure>
      <p>
        Fifteen projects had paired Ruff and Pylint reports without recorded analysis errors. Five
        had incomplete reports and one had no July reports. We screened all 21 repositories for
        configuration files and selected GitHub Actions commands.
      </p>
      {[...new Set(data.lint.map((r) => r.group))].map((group) => (
        <div key={group}>
          <h3>{group}</h3>
          <Plot
            title={group}
            rows={data.lint
              .filter((r) => r.group === group)
              .map((r) => [r.indicator, Number(r.projects), Number(r.assessed)])}
          />
        </div>
      ))}
      <figcaption>
        Longer bars mean more projects met the criterion. A–C require zero findings for the selected
        rule. D requires evidence of the stated practice. The July audit used 100 characters per
        line; PEP 8 generally recommends 79. Selected rules cover only part of PEP 8 and PEP 257.
        Configuration files alone cannot establish enforcement.
      </figcaption>
      <details>
        <summary>Supporting data: raw violation counts and rates</summary>
        <dl>
          {data.lint
            .filter((r) => r.source !== 'repository')
            .map((r) => (
              <div key={r.rule}>
                <dt>
                  {r.source} {r.rule}
                </dt>
                <dd>
                  {r.total} findings · median {r.median_per_kloc} per 1,000 lines
                </dd>
              </div>
            ))}
        </dl>
        <p>Project medians include zero counts. Line counts exclude comments and blank lines.</p>
      </details>
    </figure>
  )
}

function RecordView({ p }: { p: Tool }) {
  const py = python.find((x) => x.id === p.id)
  const repeat = refresh.find((r) => r.project === p.id)
  return (
    <article className="panel study record usability">
      <a href={link(6)}>Back to July project records</a>
      <h1>{p.name} usability</h1>
      <p>
        1 July 2026 · Frozen pilot · <a href={`#/software/${p.id}`}>Full software report</a>
      </p>
      {repeat && (
        <details>
          <summary>December 2026 command checks</summary>
          <p>
            {repeat.matching_july_lock
              ? 'Same dependency lock as July.'
              : 'Different dependency lock from July.'}
          </p>
          <dl>
            {repeat.probes.map((r) => (
              <div key={r.probe}>
                <dt>
                  {
                    (
                      {
                        help: 'Help',
                        invalid: 'Unknown option',
                        version: 'Version',
                        noargs: 'No arguments',
                      } as Record<string, string>
                    )[r.probe]
                  }
                </dt>
                <dd>
                  {r.status === 'OBSERVED'
                    ? `Exit ${r.exit} · ${r.sizes[0]} bytes stdout · ${r.sizes[1]} bytes stderr`
                    : label(r.status)}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <h2>Repository resources</h2>
      <p>Detected: {p.found.join(', ')}.</p>
      <p>No match: {resources.filter((r) => !p.found.includes(r)).join(', ') || 'None'}.</p>
      <h2>Input scenarios</h2>
      <p>
        {p.column
          ? `Column ${p.column} in the matched comparison.`
          : 'Outside the matched subset because at least one check was incomplete or inapplicable.'}
      </p>
      <dl>
        {scenarios.map((s, i) => (
          <div key={s}>
            <dt>{s}</dt>
            <dd>{label(p.results[i])}</dd>
          </div>
        ))}
      </dl>
      {py && <PythonRecord p={py} />}
      {py && (
        <>
          <h2>Python coding practices</h2>
          <dl>
            {data.lintRecords
              .filter((r) => r.project === p.id)
              .map((r) => (
                <div key={r.rule}>
                  <dt>{r.indicator}</dt>
                  <dd>
                    {r.coverage === 'MISSING'
                      ? 'Unassessed · no July report'
                      : r.coverage === 'PARTIAL'
                        ? 'Unassessed · incomplete report'
                        : r.source === 'repository'
                          ? r.reference
                            ? `Met · ${r.reference}`
                            : 'No match in reviewed files'
                          : r.meets_criterion === 'True'
                            ? 'Met · zero findings'
                            : `Not met · findings: ${r.count}`}
                  </dd>
                </div>
              ))}
          </dl>
        </>
      )}
    </article>
  )
}

const sections = [
  ['Documentation', 'User documentation and release information', Documentation, 1],
  ['Interface', 'Command-line interface features and user guidance', Interface, 9],
  ['Recommendations', 'Evidence for Seemann’s ten CLI recommendations', Recommendations, 10],
  ['Input errors', 'Robustness and error handling', Errors, 2],
  ['Packaging', 'Python packaging, interpreter versions and dependencies', Overview, 11],
  ['Implementation', 'Python implementation practices', Conventions, 6],
  ['Python lint', 'Python projects meeting each coding criterion', Lint, 8],
  ['December checks', 'December 2026 command checks', Refresh, 12],
  ['Packaging files', 'Python packaging files and declarations', Packaging, 3],
  ['Interpreter versions', 'Declared interpreter requirements', Interpreter, 4],
  ['Console scripts', 'Mapped Python console scripts', Console, 5],
  ['July project records', 'July project records', Records, 7],
] as const

export default function Usability() {
  const { params } = useParams()
  const id = params.get('tool')
  const section = Number(params.get('section'))
  useEffect(() => {
    const target = document.getElementById(`usability-${section}`)
    if (target) {
      target.focus({ preventScroll: true })
      target.scrollIntoView()
    } else window.scrollTo(0, 0)
  }, [section, id])
  if (id) {
    const p = common.find((x) => x.id === id)
    return p ? (
      <RecordView p={p} />
    ) : (
      <p>
        Unknown July project. <a href={link(6)}>July project records</a>
      </p>
    )
  }
  return (
    <div className="reading study-layout u-report">
      <nav aria-label="Usability contents">
        {sections.map(([name, , , key], i) => (
          <a
            key={name}
            href={link(key - 1)}
            aria-current={section === key ? 'location' : undefined}
          >
            {i < 7 && <span aria-hidden="true">{i + 6}</span>}
            {name}
          </a>
        ))}
      </nav>
      <article className="panel study usability">
        <h1>Command-line usability in 70 genomic tools</h1>
        <p>Section 2 · Frozen July 2026 pilot · 21 Python projects</p>
        <p>
          All 70 tools returned help-related text. Only 54 repositories offered both installation
          instructions and a usage example. The checks describe what users can find and how commands
          respond. Independent task completion was not tested.
        </p>
        <p className="caption">
          <a href={`${import.meta.env.BASE_URL}figures-6-12.pdf`} download>
            Figures 6–12 (PDF)
          </a>{' '}
          · <a href={link(11)}>December rerun</a> ·{' '}
          <a href="#/methods">July methods and corrections</a> ·{' '}
          <a href="#/study">Separate December stewardship study</a>
        </p>
        {sections.map(([name, title, Content, key], i) => (
          <section key={name}>
            <h2 id={`usability-${key}`} tabIndex={-1}>
              {i < 7 && <span>Figure {i + 6}. </span>}
              {key === 3 && <span>Supplement. </span>}
              {title}
            </h2>
            <Content />
          </section>
        ))}
      </article>
    </div>
  )
}
