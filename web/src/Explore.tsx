import { useState } from 'react'
import { contractCatalogue, practiceDescriptions } from './catalogue'
import { Bar, Copy, dateLabel, deps, Resource, statuses, Tabs, useParams } from './common'
import type { Index } from './dataset'
import type { AggregateRule } from './types'
import { softwareHref } from './projects'
import { Measures } from './Measures'
import { FindingsTable } from './FindingsTable'

function Usage({ d, compact = false }: { d: Index; compact?: boolean }) {
  const total = d.projects.length
  const rows = [...d.aggregate.robustness].sort(
    (a, b) => (b.statuses.FAIL ?? 0) - (a.statuses.FAIL ?? 0),
  )
  if (!compact)
    for (const [check_id, entry] of Object.entries(contractCatalogue)) {
      if (rows.some((r) => r.check_id === check_id)) continue
      const counts: Record<string, number> = {}
      for (const p of d.projects) {
        const key = p.contracts.find((a) => a.check_id === check_id)?.status ?? 'MISSING'
        counts[key] = (counts[key] ?? 0) + 1
      }
      rows.push({ check_id, label: entry.label, statuses: counts })
    }
  const visible = compact ? rows.slice(0, 4) : rows
  const keys = (Object.keys(statuses) as (keyof typeof statuses)[]).filter((k) =>
    visible.some((x) => x.statuses[k]),
  )
  const failed = d.projects.filter((p) => p.contracts.some((c) => c.status === 'FAIL')).length
  const incomplete = d.projects.filter(
    (p) => !p.contracts.some((c) => c.status === 'FAIL') && !p.labels.usage_exemplar,
  ).length
  return (
    <section className="panel usage">
      <div className="row">
        <h2>{compact ? 'Command-line robustness' : 'Command-line behaviour'}</h2>
        <div className="legend">
          {keys.map((k) => (
            <span key={k}>
              <i className={k} />
              {statuses[k]}
            </span>
          ))}
        </div>
      </div>
      {!compact && (
        <p>
          {failed} tools had at least one recorded failure. {incomplete} had no recorded failure but
          incomplete coverage. Select a count to inspect the evidence.
        </p>
      )}
      <div role="table" aria-label={`Check outcomes across ${total} tools`}>
        <div className="scenario heading" role="row">
          <span role="columnheader">Scenario</span>
          <span role="columnheader">All {total} tools</span>
            <span role="columnheader">Passed / tested</span>
        </div>
        {visible.map(({ label, check_id, statuses: counts }) => {
          const n = (counts.PASS ?? 0) + (counts.FAIL ?? 0)
          return (
            <div key={check_id} className="scenario" role="row">
              <strong role="rowheader">{label}</strong>
              <div role="cell">
                <Bar total={total} parts={keys.map((k) => [k, counts[k] ?? 0])} />
                <div className="counts">
                  {keys.map((k) =>
                    counts[k] ? (
                      <a
                        key={k}
                        aria-label={`${label}: ${counts[k]} ${statuses[k]}`}
                        href={softwareHref({ robustness: check_id, outcome: k.toLowerCase() })}
                      >
                        {counts[k]} {statuses[k]}
                      </a>
                    ) : null,
                  )}
                </div>
              </div>
              <b
                role="cell"
                aria-label={
                  n ? `${counts.PASS ?? 0} passes in ${n} completed checks` : 'Unavailable'
                }
              >
                {n
                  ? `${counts.PASS ?? 0}/${n} · ${Math.round((100 * (counts.PASS ?? 0)) / n)}%`
                  : 'Unavailable'}
              </b>
            </div>
          )
        })}
      </div>
      <div className="row note">
        <small>Only completed checks count towards the pass rate.</small>
        {compact ? (
          <a href="#/explore?tab=Usage">View all {rows.length} scenarios →</a>
        ) : (
          <a href="#/methods?section=5">Command-line test methods →</a>
        )}
      </div>
    </section>
  )
}
const practiceName = (name: string) =>
  name === 'Recognized standard tests' ? 'Tests detected' : name
function Practices({ d, compact = false }: { d: Index; compact?: boolean }) {
  const { params, change } = useParams()
  const items = Object.entries(d.aggregate.repository_practice_counts).sort((a, b) => b[1] - a[1])
  const key = items.find(([x]) => x === params.get('practice'))?.[0] ?? 'Verification CI'
  const n = d.aggregate.repository_practice_counts[key]
  const total = d.projects.length
  const both = d.projects.filter(
    (p) =>
      p.repository.practices['Verification CI'] &&
      p.repository.practices['Recognized standard tests'],
  ).length
  const list = (
    <section className="panel">
      <div className="row">
        <h2>Repository practices</h2>
        {compact ? <a href="#/explore">Explore all →</a> : <small>{total} repositories</small>}
      </div>
      {items
        .filter(([k]) => !compact || !['Usage example', 'Citation information'].includes(k))
        .map(([k, v]) => {
          const content = (
            <>
              <span>{practiceName(k)}</span>
              <Bar total={total} parts={[[`PASS`, v]]} />
              <b>
                {v} / {total}
              </b>
            </>
          )
          return compact ? (
            <a className="practice" key={k} href={`#/explore?practice=${encodeURIComponent(k)}`}>
              {content}
            </a>
          ) : (
            <button
              key={k}
              className="practice"
              aria-pressed={k === key}
              onClick={() => change({ practice: k })}
            >
              {content}
            </button>
          )
        })}
    </section>
  )
  if (compact) return list
  return (
    <div className="grid explore">
      {list}
      <section className="panel">
        <h2>{practiceName(key)}</h2>
        <p>
          <strong className="number">{n}</strong> of {total} repositories
        </p>
        {['pass', 'fail'].map((outcome) => (
          <a key={outcome} className="line row" href={softwareHref({ practice: key, outcome })}>
            {outcome === 'pass' ? 'Detected' : 'Not detected'}
            <b>{outcome === 'pass' ? n : total - n} tools →</b>
          </a>
        ))}
        <h3>Detection criteria</h3>
        <p>{practiceDescriptions[key]} Detection alone cannot establish effectiveness.</p>
        <p>
          {both} of {total} have both standard test patterns and verification CI.
        </p>
        <a href="#/methods?section=3">Read the methods →</a>
      </section>
    </div>
  )
}
export function Dependencies({ d }: { d: Index }) {
  const counts = d.aggregate.dependency_coverage_counts
  const n = counts.runtime_scanned ?? 0
  const total = d.projects.length
  const clear = d.projects.filter(
    (p) =>
      p.dependency_advisories.observed.coverage_status === 'runtime_scanned' &&
      p.dependency_advisories.observed.runtime_advisory_count === 0,
  ).length
  const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a])
  return (
    <section className="panel">
      <h2>Runtime dependency coverage</h2>
      <p>
        <strong className="number">{n}</strong> of {total} tools scanned
      </p>
      <Bar
        parts={keys.map((k, i) => [['PASS', 'NOT_APPLICABLE', 'NOT_RUN'][i] ?? 'ERROR', counts[k]])}
        total={total}
      />
      <div className="legend">
        {keys.map((k, i) => (
          <a key={k} href={softwareHref({ dependencyCoverage: k })}>
            <i className={['PASS', 'NOT_APPLICABLE', 'NOT_RUN'][i] ?? 'ERROR'} />
            {counts[k]} {deps[k] ?? k}
          </a>
        ))}
      </div>
      <p className="note">
        {n > 0 && (
          <>
            Of the {n} scanned,{' '}
            <a href={softwareHref({ exemplar: 'dependencies' })}>
              {clear} returned no known advisories
            </a>
            .{' '}
          </>
        )}
        {total - n} tools were outside scan coverage.
      </p>
    </section>
  )
}
export function Overview({ d }: { d: Index }) {
  const [q, set] = useState('')
  return (
    <>
      <div className="row intro">
        <div>
          <h1>Bioinformatics software practices</h1>
          <p>
            {d.projects.length} command-line tools reviewed · {dateLabel(d.snapshot_date)}
          </p>
          <a className="study-link" href="#/study">
            Maintenance and handover study · 60 projects · December 2026
          </a>
          <br />
          <a className="study-link" href="#/usability">
            Usability and Python study · 70 tools · July pilot and December checks
          </a>
        </div>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            location.hash = softwareHref({ query: q.trim() })
          }}
        >
          <input
            aria-label="Find software"
            type="search"
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Find software by name…"
          />
          <button>Search</button>
        </form>
      </div>
      <Usage d={d} compact />
      <div className="grid">
        <Practices d={d} compact />
        <Dependencies d={d} />
      </div>
    </>
  )
}
export function Explore({ d }: { d: Index }) {
  const { params, change } = useParams()
  const metric = params.get('metric')
  const tab =
    params.get('tab') ||
    (!metric || /^(days_since_|active_months_|commits_last_)/.test(metric)
      ? 'Repository'
      : metric === 'dependency_advisories'
        ? 'Dependencies'
        : 'Source')
  return (
    <>
      <div className="row">
        <h1>Assessment results</h1>
        <Copy />
      </div>
      <Tabs
        items={['Repository', 'Usage', 'Source', 'History', 'Dependencies', 'Findings']}
        active={tab}
        onSelect={(tab) => change({ tab, metric: '', language: '', analyzer: '' })}
      />
      {tab === 'Repository' ? (
        <>
          <Practices d={d} />
          <Measures d={d} mode="Repository" />
        </>
      ) : tab === 'Usage' ? (
        <Usage d={d} />
      ) : tab === 'Dependencies' ? (
        <>
          <Dependencies d={d} />
          <Measures d={d} mode="Dependencies" />
        </>
      ) : tab === 'Findings' ? (
        <section className="panel">
          <h2>Static analysis</h2>
          <p>
            Rule counts refer to analyzed components. Select one analyzer and language before
            interpreting counts. Warnings require review.
          </p>
          <Resource<AggregateRule[]> path={`${d.version}/findings`}>
            {(rows) => <FindingsTable rows={rows} />}
          </Resource>
        </section>
      ) : (
        <Measures d={d} mode={tab} />
      )}
    </>
  )
}
