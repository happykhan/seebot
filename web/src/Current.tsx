import { useEffect, useState } from 'react'
import { InclusionTable } from './InclusionTable'
import { StudyFigures } from './StudyFigures'
import { overview } from './Maintenance'
import records from './verifiedCommands.json'
import launchers from './launchers.json'
import census from './censusSummary.json'
import { maintenanceRecord } from './maintenanceRecords'
import { eventLabel, Table } from './Study'
import metadata from './reportMetadata.json'
import { Trends, trendEvidence } from './Trends'
import { Copy, useParams } from './common'
import {
  CatalogueDownloads,
  CensusTables,
  ExtraChecks,
  EvidencePanel,
  reportURL,
  terms,
  Signal,
} from './Census'
import './current.css'

declare const __DIRECTORY_EVIDENCE__: {
  aliases: Record<string, string[]>
  shared: Record<string, string>
  matched: string[]
  downloads: Record<string, [number | null, number]>
  checked: string[]
}
const evidence = __DIRECTORY_EVIDENCE__
const checkedNames = new Set(evidence.checked)
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

function DownloadCount({ id }: { id: string }) {
  const [total, months] = evidence.downloads[id]
  return (
    <span className="download-count">
      <span className="download-label">Downloads: </span>
      {total === null ? 'Unknown' : total.toLocaleString('en-US')}
      {months > 0 && months < 12 && <small>{months}/12 months</small>}
    </span>
  )
}

type Tool = (typeof records)[number]
type Probe = Tool['probes'][number]
type Metric = { id: string; title: string; measure: (tool: Tool) => boolean | null }
const markers = {
  usage_heading: 'Usage or synopsis heading',
  options_heading: 'Options or parameters heading',
  example_heading: 'Example heading',
  default_marker: 'Mention of defaults',
  url: 'Web address',
  citation_marker: 'Citation keyword',
  input_marker: 'Input keyword',
  output_marker: 'Output keyword',
  quiet_switch: '--quiet in help',
  verbose_switch: '--verbose in help',
}
const help: Metric[] = Object.entries(markers).map(([id, title]) => ({
  id,
  title,
  measure: (t) => t.markers[id as keyof typeof markers],
}))
const probes = {
  help: 'Help',
  version: 'Version',
  invalid: 'Unknown option',
  noargs: 'No arguments',
}
function measure(
  id: string,
  title: string,
  key: keyof typeof probes,
  check: (p: Probe) => boolean | null,
  python = false,
): Metric {
  return {
    id,
    title,
    measure: (t) => {
      if (python && t.language !== 'python') return null
      const p = t.probes.find((x) => x.probe === key)
      return p?.status === 'OBSERVED' ? check(p) : null
    },
  }
}
const behaviour = [
  measure('text', 'Help keyword in output', 'help', (p) => p.help_keyword),
  measure('exit', 'Help returned exit code zero', 'help', (p) => p.exit === 0),
  measure('version', 'Artifact version string detected', 'version', (p) => p.version_string),
  measure('invalid', 'Unknown option returned a nonzero exit', 'invalid', (p) => p.exit !== 0),
  measure('noargs', 'Output with no arguments', 'noargs', (p) => p.sizes.some((n) => n > 0)),
]
const diagnostics = [
  measure(
    'warning',
    'No deprecation warning in help',
    'help',
    (p) => p.deprecation === false,
    true,
  ),
  measure(
    'exception',
    'No traceback with an unknown option',
    'invalid',
    (p) => p.traceback === false,
    true,
  ),
  measure('bare', 'No traceback without arguments', 'noargs', (p) => p.traceback === false, true),
]
const all = [...help, ...behaviour, ...diagnostics]
const selected = (row: Metric, tools: Tool[] = records) => {
  const values = tools.map(row.measure)
  return [values.filter((v) => v === true).length, values.filter((v) => v !== null).length]
}
function Plot({
  title,
  rows,
  tools = records,
  points = false,
}: {
  title: string
  rows: Metric[]
  tools?: Tool[]
  points?: boolean
}) {
  return (
    <figure className={`current-plot ${points ? 'points' : ''}`} aria-label={title}>
      {rows.map((row) => {
        const [n, total] = selected(row, tools)
        return (
          <a
            key={row.id}
            href={`#/software?metric=${row.id}${tools !== records || diagnostics.includes(row) ? '&language=python' : ''}`}
          >
            <span>{row.title}</span>
            <i aria-hidden="true">
              {total > 0 && <b style={{ width: `${(100 * n) / total}%` }} />}
            </i>
            <strong>{total ? `${n} / ${total}` : 'Unknown'}</strong>
          </a>
        )
      })}
    </figure>
  )
}

export function Overview() {
  const totals = overview.totals
  const [query, set] = useState('')
  return (
    <div className="current-home">
      <header className="row intro">
        <div>
          <h1>Genomic software practices</h1>
          <p>We studied <strong>1,319 genomic software packages</strong> on Bioconda to understand how they’re maintained and what helps people keep using them.</p>
        </div>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            location.hash = `#/software?query=${encodeURIComponent(query.trim())}`
          }}
        >
          <input
            type="search"
            aria-label="Find software"
            placeholder="Find a tool or command"
            value={query}
            onChange={(e) => set(e.target.value)}
          />
          <button>Search</button>
        </form>
      </header>
      <div className="panel current-spread">
        <section>
          <h2>Activity after repository creation</h2>
          <p>
            In year five, <strong>{overview.activeYearFive} of {overview.projects} repositories</strong>{' '}
            recorded a commit or project reply to an issue. This comparison includes software
            with and without a linked paper.
          </p>
          <figure
            aria-label="Total commits in each year after GitHub repository creation"
            className="activity-columns"
          >
            {totals.map((n, i) => (
              <div key={i}>
                <strong>{n.toLocaleString('en-GB')}</strong>
                <i style={{ height: `${(n / Math.max(...totals)) * 148}px` }} />
                <span>Year {i + 1}</span>
              </div>
            ))}
          </figure>
          <p className="caption">
            Total commits across the same {overview.projects} repositories, starting in the first
            full month after GitHub creation. The separate publication analysis follows{' '}
            {overview.publishedProjects} repositories.
          </p>
          <a href="#/study">Maintenance and handover study →</a>
        </section>
        <section>
          <h2>Command-line responses</h2>
          <p>
            Of 555 builds with both responses, <strong>526 returned zero for help and a nonzero
            status for an unknown option</strong>.
          </p>
          <figure className="current-plot" aria-label="Command-line checks">
            {([
              ['Help text with --help', 427, 429],
              ['Help text with -h', 134, 136],
              ['Help exited zero', 560, 565],
              ['Help on stdout only', 474, 565],
              ['Version text', 187, 193],
              ['Unknown option: nonzero exit', 533, 558],
            ] as const).map(([label,n,total]) => (
              <a key={label} href="#/usability?section=7">
                <span>{label}</span>
                <i aria-hidden="true"><b style={{width:`${100*n/total}%`}} /></i>
                <strong>{n} / {total}</strong>
              </a>
            ))}
          </figure>
          <p className="caption">
            We tested 675 builds of 666 included packages. Each row counts interpretable
            responses to that check. Some builds supplied both help switches.
          </p>
          <a href="#/usability">Usability and Python study →</a>
        </section>
      </div>
      <nav className="current-index" aria-labelledby="explore-evidence">
        <h2 id="explore-evidence">Explore Seebot</h2>
        {[
          ['study', 'Maintenance', 'Follow repository activity, issue replies and handover guidance.'],
          ['usability', 'Usability', 'See how tools provide help, handle errors and document usage.'],
          ['explore', 'Command checks', 'Compare command behaviour and help text across tools or focus on Python.'],
          ['software', 'Directory', 'Find a package, sort by downloads and inspect its records.'],
          ['methods', 'Methods', 'Check how we selected packages, ran tests and handled missing data.'],
          ['guidance', 'Checklist', 'Review your tool’s documentation, packaging and command behaviour.'],
        ].map(([slug, title, description]) => (
          <a key={slug} href={`#/${slug}`} aria-labelledby={`explore-${slug}`}>
            <strong id={`explore-${slug}`}>{title}</strong>
            <span aria-hidden="true">→</span>
            <span>{description}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}

export function Usability() {
  const { params } = useParams()
  const requested = Number(params.get('section'))
  const section = requested
  const id = params.get('tool')
  useEffect(() => {
    if (!id) document.getElementById(`commands-${section}`)?.focus()
  }, [section, id])
  if (id) return <Software id={id} />
  return (
    <StudyFigures>
        <h2>Explore the 70 pilot installations</h2>
        <p>23 December 2026 · 255 interpretable observations from 264 checks</p>
        <p>
          We examined the primary command of each tool. Select a row to see the underlying records.
          Counts describe what appeared in the terminal. They cannot establish whether someone could
          complete a task independently.
        </p>
        <section>
          <h2 id="commands-1" tabIndex={-1}>
            Information in terminal help
          </h2>
          <p>
            All 68 interpretable outputs contained a help-related keyword. Six contained an example
            heading. Examples presented without a heading may have been missed.
          </p>
          <Plot title="Help text markers" rows={help} points />
          <p className="caption">
            Literal English headings, keywords and switches in the captured text. A link may point
            to a repository or publication rather than a manual.
          </p>
        </section>
        <section>
          <h2 id="commands-2" tabIndex={-1}>
            Command behaviour and exit status
          </h2>
          <p>
            Eight commands returned a nonzero status for help. Five returned zero with the
            unrecognised option, a response that automated workflows may interpret as success.
          </p>
          <Plot title="Command outcomes" rows={behaviour} />
          <p className="caption">
            The version check looks for a substring. Output without arguments may be an error. These
            checks used no input files.
          </p>
        </section>
        <section>
          <h2 id="commands-3" tabIndex={-1}>
            Python runtime diagnostics
          </h2>
          <p>
            Among the 19 installations with both observations, two printed a traceback without
            arguments and none did so for the unknown option.
          </p>
          <Plot title="Python checks" rows={diagnostics} />
          <p className="caption">
            The chart uses all assessed responses per scenario in Python-leading repositories.
            Timeouts are excluded. Warning filters can suppress messages.
          </p>
        </section>
        <section>
          <ExtraChecks />
          <h2>Assessment coverage</h2>
          <p>
            Six probes were affected by write restrictions in two installations. Three exceeded the
            time limit. All nine are excluded from the measured proportions.
          </p>
          <a href="#/explore">Explore command checks →</a>
        </section>
    </StudyFigures>
  )
}

export function Explore() {
  const { params, change } = useParams()
  const py = params.get('language') === 'python'
  const subset = py ? records.filter((r) => r.language === 'python') : records
  return (
    <article className="panel current-explore">
      <div className="row">
        <h1>Command behaviour and help text</h1>
        <Copy />
      </div>
      <div className="tabs">
        {['All tools', 'Python'].map((s, i) => (
          <button
            key={s}
            aria-pressed={py === !!i}
            onClick={() => change({ language: i ? 'python' : '' })}
          >
            {s}
          </button>
        ))}
      </div>
      <p>
        {subset.length} tools · Select any observation to inspect individual results and exclusions.
      </p>
      <h2>Command behaviour</h2>
      <Plot title="Behaviour" rows={behaviour} tools={subset} />
      <h2>Help content</h2>
      <Plot title="Help content" rows={help} tools={subset} points />
      <h2>Python diagnostics</h2>
      <Plot title="Python diagnostics" rows={diagnostics} tools={subset} />
      <CensusTables />
    </article>
  )
}

const state = (result: boolean | null) => (result === null ? 'Unassessed' : result ? 'Yes' : 'No')
type Metadata = {
  description: string
  version: string
  dependencies?: string[]
  help?: string[]
  versionArgs?: string[]
  readme?: { commit: string; sha256: string; installation: string; usage: string; citation: string }
}
const catalog: Record<string, Metadata> = metadata
const directory = Object.keys(metadata).map((id) => ({
  id,
  tool: records.find((t) => t.project === id),
  steward: maintenanceRecord(id),
}))
const languages: Record<string, string> = {
  cpp: 'C++',
  c: 'C',
  java: 'Java',
  python: 'Python',
  perl: 'Perl',
  cython: 'Cython',
  rust: 'Rust',
}

const quickChecks = [
  { label: 'Help exits zero', metric: behaviour[1] },
  { label: 'Version text', metric: behaviour[2] },
  { label: 'Unknown option exits nonzero', metric: behaviour[3] },
]

function Indicator({ tool, metric }: { tool: Tool; metric: Metric }) {
  const result = metric.measure(tool)
  const marker = help.includes(metric) || metric.id === 'version' || metric.id === 'text'
  if (metric.id === 'noargs' && result !== null) return <span>{state(result)}</span>
  if (result === null) return <span className="signal unknown">Unassessed</span>
  if (result) return <span className="signal met">{marker ? 'Match' : 'Met'}</span>
  return marker ? (
    <span className="signal review">No match</span>
  ) : (
    <span className="signal unmet">Unmet</span>
  )
}

function Key() {
  return (
    <div className="signal-key">
      <span className="signal met">Met or matched</span>
      <span className="signal review">No text match · review</span>
      <span className="signal unmet">Check unmet</span>
      <span className="signal unknown">Unassessed</span>
    </div>
  )
}

function QuickChecks({ tool }: { tool: Tool }) {
  return (
    <span className="quick-checks">
      {quickChecks.map(({ label, metric }) => (
        <span key={metric.id}>
          <span className="check-name">{label}</span>
          <Indicator tool={tool} metric={metric} />
        </span>
      ))}
    </span>
  )
}

function Results({ tool, rows }: { tool: Tool; rows: Metric[] }) {
  return (
    <dl className="result-list">
      {rows.map((m) => (
        <div key={m.id}>
          <dt>{m.title}</dt>
          <dd>
            <Indicator tool={tool} metric={m} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Recommendations({ tool, info }: { tool: Tool; info: Metadata }) {
  const observed = (key: string) =>
    tool.probes.find((p) => p.probe === key && p.status === 'OBSERVED')
  const invalid = observed('invalid')
  const bare = observed('noargs')
  const stream = invalid?.sizes
  const launcher = launchers[tool.project as keyof typeof launchers]
  const scriptMarker = (line: number | null, kind: string) =>
    line === null
      ? 'Unassessed: no complete text launcher available'
      : line
        ? `${kind} marker at line ${line}. Behaviour unverified.`
        : 'No marker in the launcher. Other implementations remain possible.'
  const unavailable = 'Unassessed'
  const switchResult = (key: string, args: string[] | undefined, expected: string) => {
    const probe = observed(key)
    if (!probe) return unavailable
    const actual = args?.join(' ')
    if (actual !== expected)
      return `Tested ${actual || 'without arguments'}; ${expected} unassessed`
    return `${actual} · exit ${probe.exit} · ${key === 'help' ? 'help keyword' : 'version string'} ${probe[key === 'help' ? 'help_keyword' : 'version_string'] ? 'detected' : 'not detected'}`
  }
  return (
    <>
      <p>
        Evidence for{' '}
        <a href="https://doi.org/10.1186/2047-217X-2-15">Seemann’s ten recommendations</a>. Each
        observation covers one invocation. The wording and usefulness of messages were not reviewed.
      </p>
      <Table
        label="Seemann recommendations"
        columns={['Recommendation', 'December evidence']}
        rows={[
          [
            '1. No-argument guidance',
            bare
              ? bare.help_keyword
                ? 'Help keyword detected'
                : 'No help keyword detected'
              : unavailable,
          ],
          ['2. Standard help switch', switchResult('help', info.help, '--help')],
          ['3. Standard version switch', switchResult('version', info.versionArgs, '--version')],
          [
            '4. Diagnostic streams',
            stream
              ? `Unknown option: ${stream[0]} bytes on stdout, ${stream[1]} on stderr`
              : unavailable,
          ],
          [
            '5. Failure exit status',
            invalid ? `Unknown option: exit ${invalid.exit}` : unavailable,
          ],
          ['6. Parameter validation', 'Parameter values untested'],
          ['7. Portable resource paths', scriptMarker(launcher.pathMarker, 'Resource path')],
          [
            '8. Command namespace',
            `${launcher.binCount} installed bin entries. ${launcher.owners.length} package owner(s) for the primary path in this environment. Global uniqueness unassessed.`,
          ],
          [
            '9. Dependency checks at startup',
            scriptMarker(launcher.dependencyMarker, 'Dependency lookup'),
          ],
          ['10. Java launcher', scriptMarker(launcher.javaMarker, 'Java invocation')],
        ]}
      />
    </>
  )
}

function Report({ entry, suffix }: { entry: (typeof directory)[number]; suffix: string }) {
  const { id, tool, steward: s } = entry
  const info = catalog[id]
  const doc = info.readme
  const repo = tool?.repository ?? s?.repository
  const studyUrl = `#/study?tool=${id}`
  const invalid = tool?.probes.find((p) => p.probe === 'invalid' && p.status === 'OBSERVED')
  const lang = tool && languages[tool.language]
  const trends = trendEvidence(id)
  const sections = [
    ['Activity and downloads', <Trends id={id} years={s?.years} publication={s?.publication} />],
    [
      'Maintenance and stewardship',
      s ? (
        <>
          {s.date ? <p>
            Latest observed event:{' '}
            <a href={s.source}>
              {eventLabel(s.event)} on {s.date.slice(0, 10)}
            </a>
          </p> : <p>No qualifying public event date available.</p>}
          <p>
            Future maintenance policy (provisional): {s.statement}. Public activity alone cannot establish
            support.
          </p>
          <a href={studyUrl}>Stewardship record</a> · Activity, issues and handover evidence
        </>
      ) : (
        <p>
          No repository linked to this package in the maintenance analysis.
        </p>
      ),
    ],
    [
      'Documentation and discoverability',
      <>
        {doc ? (
          <>
            <p>
              First matches in the root README at the census revision. A keyword or code block alone
              cannot establish that instructions are complete.
            </p>
            <dl className="result-list">
              {(['installation', 'usage', 'citation'] as const).map((k, i) => (
                <div key={k}>
                  <dt>
                    {['Installation marker', 'Usage, example or shell block', 'Citation marker'][i]}
                  </dt>
                  <dd>
                    {doc[k] === 'NO_MATCH' ? (
                      <span className="signal review">No match</span>
                    ) : (
                      <a
                        className="signal met"
                        href={`${doc.commit.replace('/commit/', '/blob/')}/README.md#L${doc[k]}`}
                      >
                        Line {doc[k]}
                      </a>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p className="signal unknown">
            The initial README.md screen was unavailable. See Evidence and provenance for the
            expanded search across filenames and revisions.
          </p>
        )}
        {tool && (
          <details>
            <summary>Terminal help markers</summary>
            <Results tool={tool} rows={help} />
          </details>
        )}
      </>,
    ],
    [
      'Command-line usability',
      tool ? (
        <>
          <p>
            23 December 2026 · {tool.probes.filter((p) => p.status === 'OBSERVED').length} of{' '}
            {tool.probes.length} attempted checks interpretable. Only completed observations
            contribute to results.
          </p>
          <Table
            label="Command evidence"
            columns={['Invocation', 'Result', 'Exit', 'stdout bytes', 'stderr bytes']}
            rows={Object.entries(probes).map(([key, title]) => {
              const p = tool.probes.find((r) => r.probe === key)
              return [
                title,
                p?.reason ?? (p ? 'Observed' : 'Not run'),
                p?.exit ?? '—',
                p?.sizes[0] ?? '—',
                p?.sizes[1] ?? '—',
              ]
            })}
          />
          <Results tool={tool} rows={behaviour} />
        </>
      ) : (
        <p>
          Outside the December command sample. Command behaviour, Seemann’s recommendations, input
          robustness and language-specific checks were not assessed.
        </p>
      ),
    ],
    ['Seemann’s recommendations', tool && <Recommendations tool={tool} info={info} />],
    [
      'Robustness and error handling',
      tool && (
        <>
          <p>
            {invalid
              ? `The unknown option returned exit code ${invalid.exit}. ${invalid.exit === 0 ? 'A workflow may interpret zero as success.' : 'A nonzero code signals failure to the caller.'}`
              : 'The unknown-option check was inconclusive.'}
          </p>
          <p>
            See Evidence and provenance for the separate missing path, empty file, punctuation and
            JSON controls. The controls do not test scientific file validity.
          </p>
        </>
      ),
    ],
    [
      'Language-specific assessments',
      tool && (
        <>
          {tool.language === 'python' ? (
            <>
              <p>
                Python diagnostics in the captured output. Warning filters can suppress messages.
              </p>
              <Results tool={tool} rows={diagnostics} />
            </>
          ) : (
            <p>
              {lang} ·{' '}
              {tool.language === 'java' ? 'See recommendation 10 for launcher evidence. ' : ''}No
              separate language-specific checks completed.
            </p>
          )}
        </>
      ),
    ],
    [
      'Packaging and dependencies',
      tool ? (
        <>
          <p>
            Bioconda build <code>{tool.build}</code>. Direct requirements declared by this installed
            package may differ from the versions resolved in its environment.
          </p>
          <details>
            <summary>Declared dependencies ({info.dependencies?.length})</summary>
            <ul>
              {info.dependencies?.map((d) => (
                <li key={d}>
                  <code>{d}</code>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p>Channel version only. No installed build or dependency assessment.</p>
      ),
    ],
    [
      'Linting and coding conventions',
      <p>
        {census.lint.some((r) => r.package === id)
          ? 'Six Ruff checks cover selected Python source files. The counts and revision appear under Evidence and provenance.'
          : 'Outside the selected Python source screen. Coding conventions remain unassessed.'}
      </p>,
    ],
    [
      'Evidence and provenance',
      <>
        <p>
          Description and channel version:{' '}
          <a href={`https://anaconda.org/bioconda/${id}`}>Bioconda package</a>, snapshot of 22
          December 2026. <a href="#/methods">Assessment methods</a>
        </p>
        <p>
          Monthly series:{' '}
          {trends.revision && (
            <>
              <a href={`${trends.repository}/commit/${trends.revision}`}>default branch revision</a>{' '}
              and public GitHub issues.{' '}
            </>
          )}
          Commits use the committer date and require a linked, non-bot author. Replies exclude bots
          and unidentified participants. Months before the first complete repository month are
          unavailable. Downloads come from{' '}
          <a href="https://anaconda-package-data.s3.amazonaws.com/?prefix=conda/monthly/">
            Anaconda’s monthly package records
          </a>
          .
        </p>
        {s && (
          <p>
            Stewardship census: 22 December 2026 ·{' '}
            <a href={studyUrl}>Sources and retrieval limits</a>
          </p>
        )}
        {doc && (
          <p>
            <a href={doc.commit}>README revision</a> · SHA-256: <code>{doc.sha256}</code>
          </p>
        )}
        {tool && (
          <details>
            <summary>Build and evidence identifiers</summary>
            <p>Cluster 3 · Slurm task {tool.run}</p>
            {Object.entries({
              Artifact: tool.artifact,
              'Environment lock': tool.lock,
              Executable: tool.binary,
              Plan: tool.plan,
              Script: tool.script,
            }).map(([label, value]) => (
              <p key={label}>
                {label} SHA-256: <code>{value}</code>
              </p>
            ))}
            {tool.probes.map((p) => (
              <p key={p.probe}>
                {probes[p.probe as keyof typeof probes]} · {p.started_at} · {p.seconds} s ·{' '}
                {p.status}
                <br />
                stdout SHA-256: <code>{p.stdout_sha256}</code>
                <br />
                stderr SHA-256: <code>{p.stderr_sha256}</code>
              </p>
            ))}
          </details>
        )}
        <EvidencePanel id={id} />
        <a download={`seebot-${id}-2026-12.json`} href={reportURL(id)}>
          Download this report (JSON)
        </a>
      </>,
    ],
  ] as const
  function jump(i: number) {
    const h = document.getElementById(`report-${i}`)
    h?.focus({ preventScroll: true })
    h?.scrollIntoView()
  }
  return (
    <div className="reading study-layout software-report">
      <nav aria-label="Report sections">
        {sections.map(
          ([title, body], i) =>
            body && (
              <button key={title} onClick={() => jump(i)}>
                {title}
              </button>
            ),
        )}
      </nav>
      <article className="panel study report">
        <div className="row">
          <a href={'#/software' + suffix}>Back to search</a>
          <Copy />
        </div>
        <h1>{tool?.name ?? id}</h1>
        <p>{info.description}</p>
        <p>
          {tool ? (
            <>
              Tested version <strong>{tool.version}</strong> · <code>{tool.command}</code> · Leading
              repository language: {lang}
            </>
          ) : (
            <>Channel version {info.version} · {s ? 'Repository evidence' : 'Catalogue record'}</>
          )}{' '}
          {repo && <>· <a href={repo}>Project repository</a></>}
        </p>
        {tool && (
          <div className="report-checks">
            <QuickChecks tool={tool} />
            <Key />
            <button
              onClick={() =>
                jump(sections.findIndex(([title]) => title === 'Command-line usability'))
              }
            >
              View command evidence
            </button>
          </div>
        )}
        <select
          aria-label="Jump to report section"
          value=""
          onChange={(e) => jump(Number(e.target.value))}
        >
          <option value="" disabled>
            Jump to section
          </option>
          {sections.map(
            ([title, body], i) =>
              body && (
                <option key={title} value={i}>
                  {title}
                </option>
              ),
          )}
        </select>
        {sections.map(
          ([title, body], i) =>
            body && (
              <section key={title}>
                <h2 id={`report-${i}`} tabIndex={-1}>
                  {title}
                </h2>
                {body}
              </section>
            ),
        )}
      </article>
    </div>
  )
}

export function Software({ id }: { id?: string }) {
  const [entries, ready] = useState<typeof import('./censusIndex.json')>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    let live = true
    import('./censusIndex.json')
      .then((x) => {
        if (live) ready(x.default)
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
    }
  }, [])
  if (failed)
    return (
      <p role="alert">
        Directory unavailable. <button onClick={() => location.reload()}>Reload the release</button>
      </p>
    )
  if (!entries) return <p role="status">Loading software directory…</p>
  return <Directory entries={entries} id={id} />
}

function Directory({ entries, id }: { entries: typeof import('./censusIndex.json'); id?: string }) {
  const { params, change: update } = useParams()
  const change = (values: Record<string, string>, replace = false) =>
    update({ page: '', ...values }, replace)
  const metric = all.find((m) => m.id === params.get('metric'))
  const q = params.get('query') ?? ''
  const lang = params.get('language') ?? ''
  const filter = params.get('result') ?? ''
  const current = directory.find((r) => r.id === id)
  const suffix = params.size ? '?' + params.toString() : ''
  if (id && !current && entries.some((r) => r.id === id))
    return <EvidencePanel key={id} id={id} full suffix={suffix} />
  if (id && !current)
    return (
      <p>
        Unknown tool. <a href="#/software">Software directory</a>
      </p>
    )
  if (current) return <Report key={id} entry={current} suffix={suffix} />
  const cohort = params.get('cohort') ?? ''
  const marker = params.get('marker') ?? ''
  const band = params.get('band') ?? ''
  const coverage = params.get('coverage') ?? ''
  const pilot = new Map(directory.map((e) => [e.id, e]))
  const langOf = (e: (typeof entries)[number]) =>
    pilot.get(e.id)?.tool?.language ??
    (e.language === 'C++' ? 'cpp' : e.language.toLowerCase() || 'unknown')
  const matches = entries.filter((e) => {
    const p = pilot.get(e.id)
    const t = p?.tool
    const fixed = ['original', 'additional'].includes(e.cohort)
    if (
      cohort === 'command'
        ? !t
        : cohort === 'study'
          ? !maintenanceRecord(e.id)
          : cohort === 'candidates'
            ? !fixed
            : cohort && cohort !== e.cohort && cohort !== e.eligible
    )
      return false
    if ((lang && langOf(e) !== lang) || (band && (!fixed || e.band !== band))) return false
    if (
      (coverage === 'matched' && !evidence.matched.includes(e.id)) ||
      (coverage === 'lint' &&
        !census.lint.some((x) => x.package === e.id && x.status === 'OBSERVED')) ||
      (coverage === 'mapped' && (!e.mapped || !fixed)) ||
      (coverage === 'unmapped' && e.band !== 'Unmapped') ||
      (coverage === 'readme' && !e.markers) ||
      (coverage === 'partial' && (e.markers || e.cohort === 'pilot'))
    )
      return false
    if (
      metric &&
      (!t ||
        (diagnostics.includes(metric) && t.language !== 'python') ||
        (filter && state(metric.measure(t)) !== filter))
    )
      return false
    if (
      marker &&
      (!e.mapped || !fixed || (filter && state(e.markers?.includes(marker) ?? null) !== filter))
    )
      return false
    return [e.id, e.command, t?.name ?? '', ...extraEntries(e.id)].some((x) =>
      x.toLowerCase().includes(q.trim().toLowerCase()),
    )
  })
  function extraEntries(name: string) {
    return Object.hasOwn(evidence.aliases, name) ? evidence.aliases[name] : []
  }
  const count = matches.filter((e) => checkedNames.has(e.id)).length
  type Entry = (typeof entries)[number]
  const tool = (e: Entry) => marker ? undefined : pilot.get(e.id)?.tool
  const eligibility = (e: Entry) => e.eligible === 'eligible' ? 'Included'
    : e.eligible === 'unresolved' ? 'Not included'
    : e.cohort === 'supplement' ? 'Supplementary screen' : 'Pilot only'
  const checksOnly = !marker && !metric && matches.every(e => tool(e))
  const columns: { key: string; label: string; value: (e: Entry) => string | number | null }[] = [
    { key: 'software', label: 'Software', value: e => tool(e)?.name ?? e.id },
    { key: 'command', label: 'Command', value: e => (tool(e)?.command ?? e.command) || null },
    { key: 'language', label: 'Language', value: langOf },
    metric || marker
      ? { key: 'result', label: 'Result', value: e => {
          const result = marker ? e.markers?.includes(marker) : metric?.measure(tool(e)!)
          return result == null ? null : Number(result)
        }}
      : { key: 'version', label: 'Version', value: e => tool(e)?.version ?? e.version },
    { key: 'downloads', label: 'Downloads', value: e => evidence.downloads[e.id][0] },
  ]
  if (checksOnly) {
    for (const check of quickChecks) {
      columns.push({ key: `check-${check.metric.id}`, label: check.label, value: e => {
        const result = check.metric.measure(tool(e)!)
        return result == null ? null : Number(result)
      }})
    }
  } else if (!metric) columns.push({key: 'eligibility', label: 'Eligibility', value: eligibility})
  const sort = columns.find(c => c.key === params.get('sort')) ?? columns.find(c => c.key === 'downloads')!
  const descending = (params.get('dir') ?? (sort.key === 'downloads' ? 'desc' : 'asc')) === 'desc'
  const setSort = (key: string) => change({
    sort: key,
    dir: (key === sort.key ? !descending : key === 'downloads') ? 'desc' : 'asc',
  })
  matches.sort((a, b) => {
    const x = sort.value(a), y = sort.value(b)
    if (x === null || y === null) return Number(x === null) - Number(y === null) || a.id.localeCompare(b.id)
    const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
    return (descending ? -cmp : cmp) || a.id.localeCompare(b.id)
  })
  const header = ({ key, label }: (typeof columns)[number]) => (
    <button key={key} type="button" onClick={() => setSort(key)}
      aria-label={`Sort by ${label}${sort.key === key ? descending ? ', descending' : ', ascending' : ''}`}
      className={sort.key === key ? 'active-sort' : ''}>
      {label} <span aria-hidden="true">{sort.key === key ? descending ? '↓' : '↑' : '↕'}</span>
    </button>
  )
  const size = cohort === 'command' ? 70 : 50
  const pages = Math.max(1, Math.ceil(matches.length / size))
  const page = Math.min(pages, Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1))
  const visible = matches.slice((page - 1) * size, page * size)
  const paginate = pages > 1 && (
    <div className="row census-pages">
      <button disabled={page === 1} onClick={() => change({ page: String(page - 1) })}>
        Previous
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button
        disabled={page === pages}
        onClick={() => {
          change({ page: String(page + 1) })
          window.scrollTo(0, 0)
        }}
      >
        Next
      </button>
    </div>
  )
  return (
    <section className="panel current-directory">
      <div className="row">
        <h1>Software directory</h1>
        <Copy />
      </div>
      <div className="controls">
        <input
          type="search"
          aria-label="Find software"
          placeholder="Tool or command"
          value={q}
          onChange={(e) => change({ query: e.target.value }, true)}
        />
        <select
          aria-label="Cohort"
          value={cohort}
          onChange={(e) => change({ cohort: e.target.value })}
        >
          <option value="">All records</option>
          <option value="candidates">All candidates</option>
          <option value="original">Original screen</option>
          <option value="additional">Additional candidates</option>
          {census.supplementary > 0 && <option value="supplement">Supplementary screen</option>}
          <option value="eligible">Included</option>
          <option value="unresolved">Not included</option>
          <option value="command">Command study</option>
          <option value="study">Maintenance records</option>
          <option value="pilot">Pilot outside screen</option>
        </select>
        <select
          aria-label="Language"
          value={lang}
          onChange={(e) => change({ language: e.target.value })}
        >
          <option value="">All languages</option>
          {[...new Set(entries.map(langOf))].sort().map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select
          aria-label="Observation"
          value={marker ? 'doc:' + marker : (metric?.id ?? '')}
          onChange={(e) =>
            change({
              metric: e.target.value.startsWith('doc:') ? '' : e.target.value,
              marker: e.target.value.startsWith('doc:') ? e.target.value.slice(4) : '',
              result: '',
            })
          }
        >
          <option value="">All observations</option>
          {Object.entries(terms).map(([k, v]) => (
            <option key={k} value={'doc:' + k}>
              README: {v}
            </option>
          ))}
          {all.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Coverage"
          value={coverage}
          onChange={(e) => change({ coverage: e.target.value })}
        >
          <option value="">All coverage</option>
          <option value="mapped">Mapped candidates</option>
          <option value="unmapped">Unmapped candidates</option>
          <option value="readme">README assessed across screens</option>
          <option value="partial">Candidate README unassessed</option>
          <option value="matched">Matched input controls</option>
          <option value="lint">Python source assessed</option>
        </select>
        <select
          aria-label="Commit interval"
          value={band}
          onChange={(e) => change({ band: e.target.value })}
        >
          <option value="">All commit intervals</option>
          {[...new Set(entries.map((e) => e.band))]
            .filter((x) => x !== 'Outside')
            .map((x) => (
              <option key={x}>{x}</option>
            ))}
        </select>
        {(metric || marker) && (
          <select
            aria-label="Result"
            value={filter}
            onChange={(e) => change({ result: e.target.value })}
          >
            <option value="">All results</option>
            {['Yes', 'No', 'Unassessed'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        <a href="#/software">Clear filters</a>
      </div>
      <p>
        {matches.length.toLocaleString('en-US')} records · {count} with command checks. Language
        refers to the leading repository language at collection. Versions below are{' '}
        {cohort === 'command' ? 'tested builds' : 'labelled by source'}.
        {' '}Downloads cover November 2025–October 2026. Partial totals show the number of months recorded.
      </p>
      {q.trim() && (
        <p>
          Search includes package-owned bin entries, which can include helpers. The command column
          shows the primary or candidate command.
        </p>
      )}
      {metric && <h2>{metric.title}</h2>}
      {metric && diagnostics.includes(metric) && (
        <p>Applies to 21 builds from Python-leading repositories.</p>
      )}
      {marker && (
        <>
          <h2>README · {terms[marker]}</h2>
          <p>
            This filter covers mapped candidates in{' '}
            {new Set(matches.map((e) => evidence.shared[e.id] ?? e.id)).size.toLocaleString(
              'en-US',
            )}{' '}
            distinct repositories. Shared repositories appear once per package.
          </p>
        </>
      )}
      {band && <p>Commit intervals cover the fixed candidate set.</p>}
      {matches.length > 0 && metric?.id !== 'noargs' && <Key />}
      {paginate}
      {matches.length > 0 && <>
        <div className="directory-sort">
          <label>Sort by
            <select aria-label="Sort by" value={sort.key} onChange={e => setSort(e.target.value)}>
              {columns.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => setSort(sort.key)}>
            {descending ? '↓ Descending' : '↑ Ascending'}
          </button>
        </div>
        <div className={`directory-head${metric ? ' metric-head' : ''}`}>
          {columns.slice(0,5).map(header)}
          {checksOnly ? <div className="quick-checks">{columns.slice(5).map(header)}</div> : columns.slice(5).map(header)}
        </div>
      </>}
      {visible.map((e) => {
        const t = pilot.get(e.id)?.tool
        const href = `#/software/${e.id}${suffix}`
        if (marker || !t)
          return (
            <a className="tool-row catalog-row" key={e.id} href={href}>
              <strong>{e.id}</strong>
              <code>{e.command || 'Unconfirmed'}</code>
              <span>{langOf(e)}</span>
              {marker ? (
                <Signal value={e.markers?.includes(marker) ?? null} />
              ) : (
                <span>Channel {e.version}</span>
              )}
              <DownloadCount id={e.id} />
              <span>{eligibility(e)}</span>
            </a>
          )
        return (
          <a
            className={`tool-row${metric ? '' : ' with-checks'}`}
            key={t.project}
            href={`#/software/${t.project}${suffix}`}
          >
            <strong>{t.name}</strong>
            <code>
              {t.command}
              {q.trim() &&
                extraEntries(e.id)
                  .filter(
                    (x) => x !== t.command && x.toLowerCase().includes(q.trim().toLowerCase()),
                  )
                  .slice(0, 1)
                  .map((x) => (
                    <small key={x}>
                      <br />
                      Bin entry: {x}
                    </small>
                  ))}
            </code>
            <span>{t.language}</span>
            <span>{metric ? <Indicator tool={t} metric={metric} /> : 'Tested ' + t.version}</span>
            <DownloadCount id={e.id} />
            {!metric && (checksOnly ? <QuickChecks tool={t} /> : <div className="mixed-checks">
              <span>{eligibility(e)}</span>
              <QuickChecks tool={t} />
            </div>)}
          </a>
        )
      })}
      {paginate}
      {!matches.length && <a href="#/software">Show all tools</a>}
    </section>
  )
}

export function Methods() {
  return (
    <article className="methods-page">
      <h1>Methods and coverage</h1>
      <InclusionTable />
      <div className="method-section">
        <h2>Dated evidence release</h2>
        <p>
          <a href="./scale/maintenance.zip" download>Download the evidence for Figures 1–5 (ZIP)</a>.
          Extract the files and run <code>python3 verify.py</code> to check the maintenance results.
        </p>
        <p>
          <a href="./scale/usability.zip" download>Download the evidence for Figures 6–12 (ZIP)</a>.
          Extract the files and run <code>python3 verify.py</code> to check the 87 criteria,
          paired responses and matched file controls.
        </p>
        <p>
          Release <code>{census.release}</code>. The channel snapshot and maintenance cutoff are 22
          December 2026 at 17:25:24 UTC. Repository documents and installed interfaces were assessed
          on 23–24 December.
        </p>
        <p>
          <a href={`${import.meta.env.BASE_URL}releases/${census.release}/evidence.zip`} download>
            Download the frozen evidence (ZIP)
          </a>
          {' · '}
          <a href={`${import.meta.env.BASE_URL}releases/${census.release}/SHA256SUMS`}>
            SHA-256 checksum
          </a>
          {' · '}
          <a href={`${import.meta.env.BASE_URL}releases/${census.release}/schema.json`}>
            Report schema
          </a>
        </p>
        <p>
          Extract the archive and run <code>python3 reproduce.py</code> to verify hashes and
          reconstruct results. Read DICTIONARY.md for fields, sources, missingness and reuse terms.
        </p>
      </div>
      <div className="method-section">
        <h2>Catalogue screening</h2>
        <figure className="screen-flow">
          <figcaption>How 13,184 Bioconda names entered the study</figcaption>
          <ol>
            <li>1,918 initial candidates + 646 priority reviews + 10,620 other names</li>
            <li>646 reviews → 380 additions, 97 adjacent applications, 169 unresolved</li>
            <li>
              <a href="#/software?cohort=candidates">2,298 fixed candidates</a> → 2,122 mapped to
              2,078 repositories, 176 unmapped
            </li>
            <li>
              Genomic command-line software →{' '}
              <a href="#/software?cohort=eligible">{census.eligibility.eligible.toLocaleString('en-US')} included</a>,{' '}
              <a href="#/software?cohort=unresolved">{census.eligibility.unresolved.toLocaleString('en-US')} not included</a>
            </li>
          </ol>
        </figure>
        <p>
          Inclusion required a documented genomic use and
          evidence that the package supplies a user-facing command. We checked descriptions,
          recipes, source declarations, documentation and installed file inventories where available.
          Of the 979 names not included, 907 had insufficient evidence, 70 awaited adjudication
          and two supplied the command only through dependencies.
        </p>
        <p>
          The catalogue includes suites and multiple names per repository. We count each stable
          repository identifier once in documentation summaries. Selecting a marker returns every
          package linked to those repositories. No
          claim of exhaustive eligibility or human validation is made.
        </p>
        <CatalogueDownloads />
        <h3>Independent masked screening</h3>
        <p>
          Two automated reviewers assessed the same 60 names in each stratum, masked to prior
          outcomes. Of 360 records, 75 need human adjudication, including 19 where both assessments
          were unresolved. The review identified likely omissions outside the candidate frame.
        </p>
        <Table
          label="Eligibility review"
          columns={['Stratum', 'Names', 'Both eligible', 'Both ineligible', 'Needs review']}
          rows={census.audit.map((r) => [
            r.stratum,
            r.names,
            r.bothEligible,
            r.bothIneligible,
            r.adjudicate,
          ])}
        />
        {census.supplementary > 0 && (
          <p>
            The supplementary screen found{' '}
            <a href="#/software?cohort=supplement">{census.supplementary} further matches</a> using
            genomic terms in summaries or README introductions, a recipe command or entry point, and
            command syntax in pinned documentation. These leads require review and stay outside the
            fixed study denominators.
          </p>
        )}
        <p>
          After excluding known archives, 741 repositories had at least two years since the last
          observed default-branch commit. Archive status was unknown for 29. At least 114 had
          another recorded signal in that interval. We counted another branch head, release or merge
          first, then an associated comment or review, then an associated new thread. The search
          missed 29 repositories and may miss events outside retrieval limits.
        </p>
      </div>
      <div className="method-section">
        <h2>Study populations</h2>
        <p>
          Of 1,319 included packages, 1,316 linked to 1,314 distinct repositories. We counted
          each repository once for documentation and maintenance. The command analyses cover
          675 tested builds of 666 included packages. Nine packages contributed two builds.
          Availability of evidence differs by check. The estimates apply to the assessed samples.
        </p>
        <p>
          We counted activity through 22 December 2026, 17:25 UTC. Each five-year comparison requires
          60 complete months of both commits and issue replies. One starts in the month after
          GitHub repository creation. The other starts in the month of a linked paper and requires
          the repository to exist at the start of that month. The groups overlap. A repository
          can predate its paper or move between hosts.
        </p>
        <p>
          In the issue study we sampled up to 25 recent
          external user issues per repository opened from 1 January 2023 to 21 December 2025.
          We measured time to the first project reply and first closure separately, including
          issues that later reopened. Closure alone does not establish resolution.
        </p>
        <a href="#/study">Stewardship definitions and project records</a>
      </div>
      <div className="method-section">
        <h2>Command observations</h2>
        <p>
          We ran one primary executable per package in an isolated Linux environment with read-only
          installations, empty standard input and no external network. We allowed 60 seconds for
          help and 30 seconds for other probes. We checked the size and SHA-256 digest of each saved
          stream.
        </p>
        <p>
          We used the documented help and available version invocations, a common unknown option and
          eligible invocations without arguments. Timeouts, installation restrictions and errors
          in the measurement process are kept separate from interpretable responses. A successful
          exit status cannot establish scientific correctness.
        </p>
      </div>
      <div className="method-section">
        <h2>Changes and corrections</h2>
        <p>24 December 2026: Table S1 documents package selection. The directory retains all
          709 tested builds across 700 names, including those outside the genomic set.
          Support routes require explicit directions
          for questions, feedback or bug reports.</p>
        <p>
          23 December 2026: the directory now includes the fixed candidate set and a separate
          supplementary search. We tightened the command pattern to exclude installation
          instructions and markup. Language now means the leading language of the linked repository
          at collection. Archive status is unknown for 51 candidate repositories.
        </p>
        <p>
          For corrections, cite the release ID, report URL and evidence field in the{' '}
          <a href="https://github.com/happykhan/seebot/issues">Seebot issue tracker</a>. Keep
          private paths and raw terminal output out of public reports.
        </p>
        <h2>Interpretation</h2>
        <p>
          Each fraction counts tools meeting the stated criterion among those assessed. Missing
          observations and audit errors cannot count as passes. Text screens detect literal markers
          in both output streams. A version substring cannot prove exact identity. The study
          measured neither scientific accuracy nor user task completion.
        </p>
        <p>
          Our reporting draws on{' '}
          <a href="https://doi.org/10.1186/2047-217X-2-15">Seemann’s recommendations</a>, the{' '}
          <a href="https://clig.dev/">Command Line Interface Guidelines</a> and{' '}
          <a href="https://www.gnu.org/prep/standards/">GNU Coding Standards</a>.
        </p>
      </div>
    </article>
  )
}
