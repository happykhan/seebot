import { useEffect, type ReactNode } from 'react'
import { Copy, dateLabel, useParams } from './common'
import { MaintenancePanel } from './Maintenance'
import { maintenanceRecord, type MaintenanceRecord } from './maintenanceRecords'
import './study.css'

const topics = [
  ['Five-year activity', 'Five years of activity from repository creation and publication'],
  ['Downloads', 'Recorded Bioconda downloads by time since last observed activity'],
  ['Replies and closures', 'Issue replies and closures during the first year of follow-up'],
  ['Handover', 'Availability of resources for repository handover'],
  ['Maintenance statements', 'Maintenance commitments and observed repository activity'],
  ['Project records', 'Project records'],
]

export function Table({ label, columns, rows, heat = false }: {
  label: string
  columns: string[]
  rows: [string, ...ReactNode[]][]
  heat?: boolean
}) {
  return (
    <div className="study-scroll" role="region" aria-label={label} tabIndex={0}>
      <table aria-label={label}>
        <thead><tr>{columns.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>
              <th scope="row">{key}</th>
              {cells.map((cell, i) => {
                const n = heat && i < 4 && key !== 'Projects' ? Number(cell) : 0
                return (
                  <td key={columns[i + 1]} style={n ? {
                    background: `color-mix(in srgb, var(--chart) ${Math.min(52, 8 + 2 * n)}%, var(--paper))`,
                    color: 'var(--text)',
                  } : undefined}>{cell}</td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function eventLabel(value: string) {
  return value.replace('pullRequests', 'pull requests').replace('pr_', 'pull request ').replaceAll('_', ' ')
}

const outcomes = ['Neither', 'Reply only', 'Reply and closure', 'Closure only']
const handover = [
  ['build', 'Source build'], ['test_command', 'Test command'], ['tests', 'Test source'],
  ['contributing', 'Contribution guide'], ['release', 'Release instructions'],
]

function RecordView({ name, p }: { name: string; p: MaintenanceRecord }) {
  return (
    <article className="panel study record">
      <div className="row"><a href="#/study?section=6">Back to project records</a><Copy /></div>
      <h1>{name} stewardship</h1>
      <a href={`#/software/${encodeURIComponent(name)}`}>Full software report</a>
      <p><a href={p.repository}>{p.repository}</a> · Source revision <code>{p.revision.slice(0, 12)}</code></p>
      {p.date ? (
        <p>Latest observed public event: <a href={p.source}>{eventLabel(p.event)} on {dateLabel(p.date.slice(0, 10))}</a>.</p>
      ) : <p>No qualifying public event date available.</p>}
      {p.years && (
        <>
          <h2>Activity after publication</h2>
          <p>Year one begins in the <a href={`https://pubmed.ncbi.nlm.nih.gov/${p.pmid}/`}>linked paper’s</a> publication month, {p.publication.slice(0, 7)}.</p>
          <Table label="Public activity after publication" columns={['Measure', ...p.years.map((_, i) => `Year ${i + 1}`)]}
            rows={[['Commits', ...p.years.map(r => r.commits)], ['Issue replies', ...p.years.map(r => r.replies)]]} />
        </>
      )}
      <h2>User issues</h2>
      {p.issues ? (
        <>
          <p>Each deadline follows the same {p.issues.reduce((n, x) => n + x, 0)} sampled issues. A closure can include a reopened issue.</p>
          <Table label="Issue follow-up" columns={['Deadline', ...outcomes]}
            rows={(p.followUp ?? []).map((values, i) => [`${[7,30,90,180,365][i]} days`, ...values])} />
        </>
      ) : <p>{p.status === 'no eligible' ? 'No eligible issues in the sampling window.' : 'Comparable issue history unavailable.'}</p>}
      <h2>Maintenance and handover</h2>
      <p>Future maintenance policy (provisional): {p.statement}. Missing evidence leaves future support uncertain.</p>
      <Table label="Handover evidence" columns={['Resource', 'Text marker']} rows={handover.map(([key, label]) => [label, p.handover[key]])} />
      <p>Unknown indicates an incomplete search. A text match cannot establish that a command works.</p>
      <a href="./scale/handover.csv" download>Handover evidence by repository (CSV)</a>
    </article>
  )
}

export function Study() {
  const { params } = useParams()
  const tool = params.get('tool')
  const section = Number(params.get('section'))
  useEffect(() => {
    const target = document.getElementById(`study-${section}`)
    if (target && !tool) {
      target.focus({ preventScroll: true })
      target.scrollIntoView()
    } else window.scrollTo(0, 0)
  }, [section, tool])
  if (tool) {
    const project = maintenanceRecord(tool)
    return project ? <RecordView name={tool} p={project} /> : (
      <p>No current maintenance record for this package. <a href={`#/software/${encodeURIComponent(tool)}`}>View the software directory</a></p>
    )
  }
  return (
    <div className="reading study-layout">
      <nav aria-label="Study contents">
        {topics.map(([label], i) => <a key={label} href={`#/study?section=${i + 1}`}>{label}</a>)}
      </nav>
      <article className="panel study study-figures">
        <h1>Maintenance and handover of genomic software</h1>
        <p>
          We linked 1,316 included packages to 1,314 repositories. The analyses below use
          different subsets depending on publication dates, observable history and the documents
          available. Activity was measured through 22 December 2026.
        </p>
        {topics.map(([label, title], i) => (
          <section key={label}>
            <h2 id={`study-${i + 1}`} tabIndex={-1}>
              {i < 5 && <span>Figure {i + 1}. </span>}{title}
            </h2>
            <MaintenancePanel index={i} />
          </section>
        ))}
      </article>
    </div>
  )
}
