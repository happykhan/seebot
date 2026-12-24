import { useEffect, useState, type ReactNode } from 'react'
import { Copy, dateLabel, useParams } from './common'
import data from './study.json'
import { MaintenancePanel } from './Maintenance'
import './study.css'

const { projects, bars } = data
type Project = (typeof projects)[number]
export function studyMatch(url: string) {
  return projects.find((p) => p.repository.toLowerCase() === url.toLowerCase())
}
const bands = ['Under 1 year', '1 to <2 years', '2 to <5 years', '5+ years']
const states = ['Found', 'No match', 'Unclear', 'Unavailable']
const outcomes = ['Neither', 'Reply only', 'Reply and closure', 'Closure only']
const items = {
  readme: 'Project README',
  install: 'Package installation',
  build: 'Source build',
  dependencies: 'Dependencies',
  cli_usage: 'CLI usage',
  example_inputs: 'Example inputs',
  expected_results: 'Expected output',
  test_command: 'Test command',
  tests: 'Test checks',
  ci: 'Tests in CI',
  contributing: 'Contribution guidance',
  license: 'Licence',
  release: 'Release procedure',
  support: 'Support route',
}
const indicators = Object.keys(items) as (keyof typeof items)[]
const fmt = (n: number) => n.toLocaleString('en-GB')
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
function median(ns: number[]) {
  const sorted = [...ns].sort((a, b) => a - b)
  return (sorted[Math.floor((ns.length - 1) / 2)] + sorted[Math.floor(ns.length / 2)]) / 2
}
const percent = (n: number, total: number) => `${((100 * n) / total).toFixed(1)}%`
const years = [0, 1, 2, 3, 4]
const yearLabels = years.map((y) => `Year ${y + 1}`)
const topics = [
  'Activity after publication',
  'Downloads',
  'Replies and closures',
  'Handover',
  'Maintenance statements',
  'Project records',
]
const href = (i: number) => `#/study?section=${i + 1}`
const record = (p: Project) => `#/study?tool=${encodeURIComponent(p.name)}`

export function Table({
  label,
  columns,
  rows,
  heat = false,
}: {
  label: string
  columns: string[]
  rows: [string, ...ReactNode[]][]
  heat?: boolean
}) {
  return (
    <div className="study-scroll" role="region" aria-label={label} tabIndex={0}>
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>
              <th scope="row">{key}</th>
              {cells.map((cell, i) => {
                const n = heat && i < 4 && key !== 'Projects' ? Number(cell) : 0
                return (
                  <td
                    key={columns[i + 1]}
                    style={
                      n
                        ? {
                            background: `color-mix(in srgb, var(--chart) ${Math.min(52, 8 + 2 * n)}%, var(--paper))`,
                            color: 'var(--text)',
                          }
                        : undefined
                    }
                  >
                    {cell}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Publication() {
  const groups = years.map((y) => projects.flatMap((p) => (p.years ? [p.years[y]] : [])))
  const split = ['Commits and replies', 'Commits only', 'Replies only', 'Neither observed']
  const fifth = groups[4]
  return (
    <>
      <p>
        Across the same 37 projects, commit volume fell 77%. In year 5,{' '}
        <strong>28 of 37 projects (76%)</strong> still had a commit or an issue reply.
      </p>
      <Table
        label="Activity in the five years from the index publication month"
        columns={['Measure', ...yearLabels]}
        rows={[
          ['Total commits', ...groups.map((g) => fmt(sum(g.map((r) => r.commits))))],
          [
            'Monthly commits per project, mean',
            ...groups.map((g) => (sum(g.map((r) => r.commits)) / (12 * g.length)).toFixed(2)),
          ],
          [
            'Annual commits per project, median',
            ...groups.map((g) => median(g.map((r) => r.commits))),
          ],
          ['Months with commits, median', ...groups.map((g) => median(g.map((r) => r.months)))],
          ['Projects with commits', ...groups.map((g) => g.filter((r) => r.commits).length)],
          ['Projects with issue replies', ...groups.map((g) => g.filter((r) => r.replies).length)],
        ]}
      />
      <div className="year-five">
        <Table
          label="Year 5 activity"
          columns={['Year 5 activity', 'Projects']}
          rows={split.map((label, i) => {
            const n = fifth.filter((r) => (r.commits ? 0 : 2) + (r.replies ? 0 : 1) === i).length
            return [label, `${n} (${Math.round((100 * n) / fifth.length)}%)`]
          })}
        />
        <p>
          Five projects with earlier commits had none in year 4 and resumed in year 5. Work became
          more intermittent. A quiet year alone tells us little about what happens next.
        </p>
      </div>
      <details>
        <summary>Project eligibility and event definitions</summary>
        <p>
          Year 1 starts with the whole UTC month of the index paper, which may postdate the first
          publication. Sixteen repositories did not yet exist at the start of that month and seven
          more lacked five years of follow-up. We excluded those periods. GitHub creation dates
          cannot establish continuous visibility.
        </p>
        <p>
          We counted linked non-bot commits including merges by commit time, setting aside 399
          unlinked commits. Replies count comments on issues by non-bot owners, members or
          collaborators other than the opener. Pull requests are excluded. Reply volume depends on
          incoming issues. Zero means no qualifying public event was observed. Deleted events and
          work elsewhere are invisible.
        </p>
      </details>
    </>
  )
}

function Downloads() {
  const [selection, select] = useState<Project[]>([])
  const groups = bands.map((b) => projects.filter((p) => p.band === b).map((p) => p.downloads))
  const x = (m: number) => `${(100 * m) / 144}%`
  const y = (n: number) => `${(100 * Math.log(3300000 / n)) / Math.log(3300000 / 20)}%`
  return (
    <>
      <p>
        The 27 projects with no observed activity for at least two calendar years recorded 298,440
        downloads. Two packages accounted for <strong>82.7% of those downloads</strong>.
      </p>
      <figure>
        <b>Annual Bioconda downloads (log scale)</b>
        <div
          className="scatter"
          role="group"
          aria-label="Annual downloads by months since last observed activity. Select a point for project details."
        >
          {[100, 1000, 10000, 100000, 1000000].map((n) => (
            <span className="horizontal" key={n} style={{ top: y(n) }}>
              <span>{fmt(n)}</span>
            </span>
          ))}
          {Array.from({ length: 13 }, (_, i) => (
            <span
              key={i}
              className={`vertical ${i % 2 ? 'minor' : ''}`}
              style={{ left: x(i * 12) }}
            >
              <span>{i * 12}</span>
            </span>
          ))}
          {projects.map((p) => (
            <button
              key={p.name}
              type="button"
              aria-label={`${p.name}: ${fmt(p.downloads)} downloads, ${p.months.toFixed(2)} months`}
              aria-pressed={selection.includes(p)}
              className="point"
              onClick={(event) => {
                if (!event.detail) return select([p])
                // Include overlapping targets, especially on narrow screens.
                const points = event.currentTarget.parentElement!.querySelectorAll('.point')
                select(
                  projects.filter((_, i) => {
                    const rect = points[i].getBoundingClientRect()
                    return (
                      event.clientX >= rect.left &&
                      event.clientX <= rect.right &&
                      event.clientY >= rect.top &&
                      event.clientY <= rect.bottom
                    )
                  }),
                )
              }}
              style={{ left: x(p.months), top: y(p.downloads) }}
            />
          ))}
        </div>
        <figcaption>Months since last observed activity · 22 December 2026</figcaption>
      </figure>
      <div className="point-details" aria-live="polite">
        {selection.length === 0
          ? 'Select a point to see the project and its download count.'
          : selection.map((p) => (
              <div key={p.name}>
                <a href={record(p)}>{p.name}</a> · {fmt(p.downloads)} downloads ·{' '}
                {p.months.toFixed(2)} months
              </div>
            ))}{' '}
        <a href={href(5)}>View all 60 values</a>
        {selection.length > 0 && <button onClick={() => select([])}>Clear selection</button>}
      </div>
      <Table
        label="Downloads by time since last observed activity"
        columns={['Measure', ...bands]}
        rows={[
          ['Projects', ...groups.map((g) => g.length)],
          ['Annual downloads', ...groups.map((g) => fmt(sum(g)))],
          ['Median per project', ...groups.map((g) => fmt(median(g)))],
          ['At least 1,000 downloads', ...groups.map((g) => g.filter((n) => n >= 1000).length)],
          ['Largest package share', ...groups.map((g) => percent(Math.max(...g), sum(g)))],
        ]}
      />
      <p>
        November 2025–October 2026 downloads include automation and dependencies. One annual window
        cannot show changes in demand or count individual users.
      </p>
      <details>
        <summary>Determination of the last activity date</summary>
        <p>
          We used the latest observed GitHub commit by author date, merge, or project-associated
          reply or review, excluding bots and releases. Retrieval limits affected 52 of 60 projects.
          An event cannot identify who accepts responsibility. A gap cannot establish withdrawal.
          The plot uses average months (2,629,746 seconds); groups use calendar anniversaries.
        </p>
      </details>
    </>
  )
}

function Stacks({ issues = false }: { issues?: boolean }) {
  const keys = issues ? outcomes : states
  const rows = issues
    ? bars.map((b) => ({ label: `Day ${b.day}`, counts: b.counts }))
    : indicators.map((k) => ({
        label: items[k],
        counts: states.map((_, i) => projects.filter((p) => p.handover[k] === i).length),
      }))
  return (
    <div className={`stacks ${issues ? 'replies' : 'resources'}`}>
      <div className="stack-key">
        {keys.map((key, i) => (
          <span key={key}>
            <i className={`part${i}`} />
            {key}
          </span>
        ))}
      </div>
      {rows.map(({ label, counts }) => {
        const total = sum(counts)
        return (
          <div key={label} className="stack-row">
            <span>{label}</span>
            <div className="stack" aria-hidden="true">
              {counts.map((n, i) =>
                n ? (
                  <span key={i} className={`part${i}`} style={{ width: `${(100 * n) / total}%` }}>
                    {issues ? percent(n, total) : n}
                  </span>
                ) : null,
              )}
            </div>
            {issues && <b>No closure {percent(counts[0] + counts[1], total)}</b>}
          </div>
        )
      })}
      <details>
        <summary>Exact counts by {issues ? 'day' : 'resource'}</summary>
        <Table
          label={issues ? 'Issue outcomes' : 'Handover evidence'}
          columns={[issues ? 'Follow-up' : 'Resource', ...keys, ...(issues ? ['No closure'] : [])]}
          rows={rows.map(({ label, counts }) => [
            label,
            ...counts,
            ...(issues ? [counts[0] + counts[1]] : []),
          ])}
        />
      </details>
    </div>
  )
}

function Replies() {
  return (
    <>
      <p>
        Of 650 issues, 291 received a project reply within a year. Of those,{' '}
        <strong>201 (69.1%)</strong> received it within seven days. At day 365, 294 issues had
        neither a reply nor a recorded closure.
      </p>
      <Stacks issues />
      <p>
        No closure combines “Neither” and “Reply only”. All five rows follow the same 650 issues
        from 50 projects. Ten other projects had no eligible issues. A first closure counts even if
        the issue reopened. Neither a reply nor closure proves resolution.
      </p>
      <details>
        <summary>Issue sampling and follow-up</summary>
        <p>
          We screened up to 300 issues per project for the latest 25 eligible issues opened from 1
          January 2023 through 21 December 2025 UTC, allowing 365 days of follow-up. We excluded
          bots, unknown openers and project owners, members and collaborators. We checked the first
          50 comments and ten closure events. Replies include acknowledgements by non-bot owners,
          members or collaborators other than the opener.
        </p>
      </details>
    </>
  )
}

function Handover() {
  return (
    <>
      <p>
        Of 40 repositories with source setup guidance,{' '}
        <strong>six also documented a test command</strong>. The search found no match in 26,
        unclear evidence in six and unavailable evidence in two.
      </p>
      <p>Among 60 selected projects, 33 documented where to ask for help, give feedback or report a bug. The evidence was inconclusive for 24 projects. The other three archives exceeded the size limit. These directions do not establish whether users received a reply.</p>
      <Stacks />
      <p>
        Among the 27 projects with a gap of at least two years, 21 had source setup guidance. Four
        of those also documented a test command, 15 had no match and two were unclear.
      </p>
      <p className="caption">
        Each row covers 60 repositories. No match requires a complete search within scope. Three
        archives exceeded the size limit; only their READMEs were checked in follow-up. Static
        matches remain provisional, and follow-up evidence awaits a second review. The pilot ran no
        commands from these projects.
      </p>
    </>
  )
}

function Statements() {
  const example = import.meta.env.BASE_URL + 'maintenance-example/'
  return (
    <>
      <p>
        Three root READMEs described a level of maintenance. Three more named a maintainer. The
        preliminary screen found no statement in <strong>54 of 60</strong>.
      </p>
      <h3>Projects by time since last observed activity</h3>
      <Table
        heat
        label="README evidence by time since last activity"
        columns={['Root README', ...bands, 'Total']}
        rows={[
          'Active development',
          'Sporadic maintenance',
          'Maintainer named only',
          'No statement found',
          'Projects',
        ].map((label) => {
          const group = projects.filter((p) => label === 'Projects' || p.statement === label)
          return [
            label,
            ...bands.map((b) => group.filter((p) => p.band === b).length),
            group.length,
          ]
        })}
      />
      <p>
        We reviewed keyword matches at pinned revisions. Statements can be undated. A named
        maintainer gives no assurance of support. The screen missed notices elsewhere:{' '}
        <a href="https://ccb.jhu.edu/software/kraken/">
          Kraken 1 announced withdrawal on its website
        </a>
        , while its README directed readers there.
      </p>
      <h3>Guidance for AI-assisted contributions</h3>
      <p>
        The screen found no explicit guidance for contributors using AI to prepare pull requests in
        the root README screens for 60 projects. Of 57 archive searches, 21 included additional
        documents. Three projects had README-only follow-up. Permission remains unknown.
      </p>
      <details>
        <summary>Contribution policy criteria</summary>
        <p>
          We looked for permission, restrictions, disclosure requirements and human review or
          testing instructions. Two repositories contained separate coding agent files. These files
          alone do not establish a policy for contributors. External websites and organisation-wide
          policies were outside the search.
        </p>
      </details>
      <div className="declaration">
        <h3>Fictional example: maintenance only</h3>
        <p>
          We support the 2.x series with bug, compatibility and security fixes. We have no plans for
          new features. Open an issue for bugs and follow SECURITY.md for private reports. We’re
          seeking a co-maintainer to help with the next patch release. Start a discussion titled
          “Co-maintainer interest”.
        </p>
        <strong>
          Confirmed by the project maintainers on 1 December 2026 · Review due 1 December 2027
        </strong>
        <div>
          <a href={example + 'MAINTENANCE.yml'} download>
            Download MAINTENANCE.yml
          </a>{' '}
          ·{' '}
          <a href={example + 'README.md'} download>
            Download example README
          </a>
        </div>
      </div>
      <p>
        This proposed declaration played no role in the pilot. A maintainer would confirm it
        annually or when plans change. After the due date, show “Confirmation overdue” beside the
        last statement and date. Commits, releases and reminders cannot renew it. Delay implies
        neither retirement nor transfer rights.
      </p>
    </>
  )
}

export function eventLabel(value: string) {
  return value
    .replace('pullRequests', 'pull requests')
    .replace('pr_', 'pull request ')
    .replaceAll('_', ' ')
}
function RecordView({ p }: { p: Project }) {
  return (
    <article className="panel study record">
      <div className="row">
        <a href={href(5)}>Back to project records</a>
        <Copy />
      </div>
      <h1>{p.name} stewardship</h1>
      <a href={`#/software/${p.name}`}>Full software report</a>
      <p>
        22 December 2026 pilot ·{' '}
        <a href={p.repository}>{p.repository.replace('https://github.com/', '')}</a>
      </p>
      <p>
        Latest observed public event:{' '}
        <a href={p.source}>
          {eventLabel(p.event)} on {dateLabel(p.date.slice(0, 10))}
        </a>
        . {p.limited && `Retrieval limits: ${p.limited.split(';').map(eventLabel).join(', ')}. `}
        Public activity cannot establish who accepts responsibility.
      </p>
      <p>
        {fmt(p.downloads)} Bioconda downloads, November 2025–October 2026, including automation and
        dependencies.
      </p>
      <h2>Post-publication maintenance activity</h2>
      <p>
        <a href={p.paper}>Index paper</a> · {dateLabel(p.publication)}. Year 1 begins in the
        publication month.
      </p>
      {p.years ? (
        <Table
          label="Public activity after publication"
          columns={['Measure', ...yearLabels]}
          rows={[
            ['Commits', ...p.years.map((r) => r.commits)],
            ['Months with commits', ...p.years.map((r) => r.months)],
            ['Issue replies', ...p.years.map((r) => r.replies)],
          ]}
        />
      ) : (
        <p>Excluded from the five-year analysis: {p.coverage}.</p>
      )}
      <h2>User issues</h2>
      {p.issues ? (
        <>
          <p>
            Outcomes by day 365 for {sum(p.issues)} sampled issues. Closure includes reopened issues
            and does not establish resolution.
          </p>
          <Table
            label="One-year outcomes"
            columns={['Outcome', 'Issues']}
            rows={p.issues.map((n, i) => [outcomes[i], n])}
          />
        </>
      ) : (
        <p>No eligible issues in the sampling window. Reply frequency is unknown.</p>
      )}
      <h2>Handover and support</h2>
      {p.supportEvidence ? (
        <p><a href={p.supportEvidence}>Published help or feedback instructions</a>. Response times were assessed separately.</p>
      ) : (
        <p>{p.handover.support === 3 ? 'Archive unavailable within the size limit.' : 'We could not verify a support route.'}</p>
      )}
      <p>
        <a href={p.readme}>Pinned root README</a>: {p.statement}. Statements may be undated. Other
        channels were outside this screen.
      </p>
      <p>
        AI-assisted contribution guidance: {p.aiPolicy} (
        {p.aiScope === 'README only'
          ? 'README only; other files unavailable'
          : 'README and selected contribution documents'}
        ).
        {p.agentFiles && ` Separate coding agent files: ${p.agentFiles}.`}
      </p>
      <p>
        Provisional static evidence. No match means the search completed within scope. Commands were
        not run.
      </p>
      <Table
        label="Handover evidence"
        columns={['Resource', 'Search result']}
        rows={indicators.map((k) => [items[k], states[p.handover[k]]])}
      />
      <a href="#/study">Study figures and methods</a>
    </article>
  )
}

function Records() {
  return (
    <>
      <p>
        Open a package for its stewardship record and sources. Months are rounded to two decimal
        places. Downloads cover November 2025–October 2026.
      </p>
      <table>
        <thead>
          <tr>
            <th>Package</th>
            <th>Months since event</th>
            <th>Downloads</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => (
            <tr key={p.name}>
              <td>
                <a href={record(p)}>{p.name}</a>
              </td>
              <td>{p.months.toFixed(2)}</td>
              <td>{fmt(p.downloads)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

const sectionTitles = [
  'Maintenance activity in the first five years after publication',
  'Recorded Bioconda downloads by time since last observed activity',
  'Issue replies and closures during the first year of follow-up',
  'Availability of resources for repository handover',
  'Maintenance commitments and observed repository activity',
  'Project records',
]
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
    const project = projects.find((p) => p.name === tool)
    return project ? (
      <RecordView p={project} />
    ) : (
      <p>
        Unknown pilot project. <a href={href(5)}>All project records</a>
      </p>
    )
  }
  return (
    <div className="reading study-layout">
      <nav aria-label="Study contents">
        {topics.map((t, i) => (
          <a key={t} href={href(i)}>
            {t}
          </a>
        ))}
      </nav>
      <article className="panel study study-figures">
        <h1>Maintenance and handover of genomic software</h1>
        <p>
          We linked 1,316 included packages to 1,314 repositories. The analyses below use
          different subsets depending on publication dates, observable history and the documents
          available. Activity was measured through 22 December 2026.
        </p>
        {[Publication, Downloads, Replies, Handover, Statements, Records].map((Content, i) => (
          <section key={topics[i]}>
            <h2 id={`study-${i + 1}`} tabIndex={-1}>
              {i < 5 && <span>Figure {i + 1}. </span>}
              {sectionTitles[i]}
            </h2>
            <MaintenancePanel index={i} />
            <details className="sample-detail">
              <summary>Selected sample: {topics[i].toLowerCase()} in 60 projects</summary>
              <p>
                This separate sample includes 15 projects in each of four groups by time since
                the last commit. It includes projects outside Table S1 and uses different
                denominators from the full analysis above.
              </p>
              <Content />
            </details>
          </section>
        ))}
      </article>
    </div>
  )
}
