import { useEffect, useState } from 'react'
import records from './december.json'
import study from './study.json'
import { studyMatch, Table } from './Study'
import { Copy, useParams } from './common'
import './current.css'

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
  const years = study.projects.flatMap((p) => (p.years ? [p.years] : []))
  const totals = [0, 1, 2, 3, 4].map((i) => years.reduce((n, p) => n + p[i].commits, 0))
  const [query, set] = useState('')
  return (
    <div className="current-home">
      <header className="row intro">
        <div>
          <h1>Genomic software practices</h1>
          <p>December 2026 · Two studies of command-line software distributed through Bioconda</p>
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
          <h2>Maintenance after publication</h2>
          <p>
            Commit volume fell 77% over five years. In year five, <strong>28 of 37 projects</strong>{' '}
            still recorded a commit or issue reply.
          </p>
          <figure
            aria-label="Total commits in each year after publication"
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
            Total commits across the same 37 projects with five years of follow-up, drawn from 60
            repositories.
          </p>
          <a href="#/study">Maintenance and handover study →</a>
        </section>
        <section>
          <h2>Information in terminal help</h2>
          <p>
            Of 68 interpretable help outputs, <strong>57 had a usage or synopsis heading</strong> and six
            contained an example heading.
          </p>
          <Plot
            title="Help text markers"
            rows={[help[0], help[3], help[1], help[4], help[5], help[2]]}
          />
          <p className="caption">
            The command study covers 70 tools. Two help responses were affected by the read-only
            installation.
          </p>
          <a href="#/usability">Usability and Python study →</a>
        </section>
      </div>
      <section className="current-index">
        <div>
          <h2>Explore the evidence</h2>
          <p>Two repositories appear in both studies. Each analysis reports its own denominator.</p>
        </div>
        <div>
          <a href="#/study?section=3">Issue replies and closures</a>
          <p>291 of 650 issues received a qualifying reply within a year.</p>
        </div>
        <div>
          <a href="#/usability?section=3">Python diagnostics</a>
          <p>Review warning and traceback checks for 21 Python projects.</p>
        </div>
        <div>
          <a href="#/guidance">Maintainer checklist</a>
          <p>Review documentation, handover, packaging and command behaviour.</p>
        </div>
      </section>
    </div>
  )
}

export function Usability() {
  const { params } = useParams()
  const requested = Number(params.get('section'))
  const section = requested === 12 ? 2 : requested
  const id = params.get('tool')
  useEffect(() => {
    if (!id) document.getElementById(`commands-${section}`)?.focus()
  }, [section, id])
  if (id) return <Software id={id} />
  const titles = ['Terminal help', 'Command behaviour', 'Python diagnostics']
  return (
    <div className="reading study-layout">
      <nav aria-label="Usability contents">
        {titles.map((s, i) => (
          <a key={s} href={`#/usability?section=${i + 1}`}>
            {s}
          </a>
        ))}
        <a href="#/software">Tool records</a>
        <a href="#/methods">Methods and coverage</a>
      </nav>
      <article className="panel study">
        <h1>Command-line usability in 70 genomic tools</h1>
        <p>23 December 2026 · 255 interpretable observations from 264 checks</p>
        <p>
          We examined the primary command of each tool. Select a row to see the underlying records.
          Counts describe what appeared in the terminal. They cannot establish whether someone could
          complete a task independently.
        </p>
        <section>
          <h2 id="commands-1" tabIndex={-1}>
            <span>Figure 6. </span>Information in terminal help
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
            <span>Figure 7. </span>Command behaviour and exit status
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
            <span>Figure 8. </span>Python runtime diagnostics
          </h2>
          <p>
            Two tools printed a Python traceback when invoked without arguments. No traceback was
            detected in the 19 completed unknown-option checks.
          </p>
          <Plot title="Python checks" rows={diagnostics} />
          <p className="caption">
            The denominator includes only assessed Python commands. Timeouts are excluded. Warning
            filters can suppress messages.
          </p>
        </section>
        <section>
          <h2>Assessment coverage</h2>
          <p>
            Six probes were affected by write restrictions in two installations. Three exceeded the
            time limit. All nine are excluded from the measured proportions.
          </p>
          <a href="#/explore">Compare assessed tools →</a>
        </section>
      </article>
    </div>
  )
}

export function Explore() {
  const { params, change } = useParams()
  const py = params.get('language') === 'python'
  const subset = py ? records.filter((r) => r.language === 'python') : records
  return (
    <article className="panel current-explore">
      <div className="row">
        <h1>Explore command checks</h1>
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
    </article>
  )
}

const state = (result: boolean | null) => (result === null ? 'Unassessed' : result ? 'Yes' : 'No')
export function Software({ id }: { id?: string }) {
  const { params, change } = useParams()
  const metric = all.find((m) => m.id === params.get('metric'))
  const q = params.get('query') ?? ''
  const lang = params.get('language') ?? ''
  const filter = params.get('result') ?? ''
  const current = records.find((r) => r.project === id)
  const suffix = params.size ? '?' + params.toString() : ''
  if (id && !current)
    return (
      <p>
        Unknown tool. <a href="#/software">Software directory</a>
      </p>
    )
  if (current) {
    const related = studyMatch(current.repository)
    return (
      <article className="panel study record report">
        <a href={'#/software' + suffix}>Back to search</a>
        <h1>{current.name}</h1>
        <p>
          {current.command} · {current.version} · {current.language} · 23 December 2026
        </p>
        <a href={current.repository}>Project repository</a>
        {related && (
          <>
            {' '}
            · <a href={`#/study?tool=${related.name}`}>Stewardship record</a>
          </>
        )}
        <h2>Primary command observations</h2>
        <Table
          label="Command evidence"
          columns={['Invocation', 'Result', 'Exit', 'stdout bytes', 'stderr bytes']}
          rows={Object.entries(probes).map(([key, title]) => {
            const p = current.probes.find((r) => r.probe === key)
            return [
              title,
              p?.reason ?? (p ? 'Observed' : 'Not assessed'),
              p?.exit ?? '—',
              p?.sizes[0] ?? '—',
              p?.sizes[1] ?? '—',
            ]
          })}
        />
        <h2>Interface and diagnostics</h2>
        <dl className="result-list">
          {all
            .filter((m) => current.language === 'python' || !diagnostics.includes(m))
            .map((m) => (
              <div key={m.id}>
                <dt>{m.title}</dt>
                <dd>{state(m.measure(current))}</dd>
              </div>
            ))}
        </dl>
        <details>
          <summary>Build and evidence identifiers</summary>
          <p>Build: {current.build}</p>
          <p>Artifact SHA-256: {current.artifact}</p>
          <p>Environment lock SHA-256: {current.lock}</p>
        </details>
      </article>
    )
  }
  const tools = records.filter(
    (t) =>
      (!lang || t.language === lang) &&
      [t.name, t.project, t.command].some((s) =>
        s.toLowerCase().includes(q.trim().toLowerCase()),
      ) &&
      (!metric || !filter || state(metric.measure(t)) === filter),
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
          aria-label="Language"
          value={lang}
          onChange={(e) => change({ language: e.target.value })}
        >
          <option value="">All languages</option>
          {[...new Set(records.map((t) => t.language))].sort().map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select
          aria-label="Observation"
          value={metric?.id ?? ''}
          onChange={(e) => change({ metric: e.target.value, result: '' })}
        >
          <option value="">All observations</option>
          {all.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
        {metric && (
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
      <p>{tools.length} tools · Primary commands reviewed on 23 December 2026</p>
      {metric && <h2>{metric.title}</h2>}
      {tools.map((t) => (
        <a className="tool-row" key={t.project} href={`#/software/${t.project}${suffix}`}>
          <strong>{t.name}</strong>
          <code>{t.command}</code>
          <span>{t.language}</span>
          <span>{metric ? state(metric.measure(t)) : t.version}</span>
        </a>
      ))}
      {!tools.length && <a href="#/software">Show all tools</a>}
    </section>
  )
}

export function Methods() {
  return (
    <article className="methods-page">
      <h1>Methods and coverage</h1>
      <div className="method-section">
        <h2>Study populations</h2>
        <p>
          The stewardship pilot follows 60 repositories through 22 December 2026. The command study
          covers 70 tools on 23 December, including 21 primarily Python projects. Two repositories
          appear in both samples. Neither sample estimates prevalence across Bioconda.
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
          eligible invocations without arguments. Six probes in PeptideShaker and SearchGUI
          encountered read-only installation paths. Three probes in RGI and scanpy-scripts timed
          out.
        </p>
      </div>
      <div className="method-section">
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
