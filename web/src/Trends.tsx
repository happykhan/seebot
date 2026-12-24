import { useState } from 'react'
import data from './trends.json'
import { Table } from './Study'
import { maintenanceRecord } from './maintenanceRecords'
import './trends.css'

type Values = (number | null)[]
type Series = { label: string; values: Values | null; tone: 'blue' | 'orange' | 'slate' }
type History = {
  commits: Values | null
  replies: Values | null
  downloads: Values
  issues: number[][] | null
  issuesEnabled?: boolean
  revision?: string
  repository?: string
}
type Years = { commits: number; replies: number }[]
const projects: Record<string, History> = data.projects
const fmt = (n: number | null) => (n == null ? 'Unavailable' : n.toLocaleString('en-GB'))
const dates = data.months.map((m) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }),
)
const sum = (values: Values) => values.reduce<number>((n, v) => n + (v ?? 0), 0)

export function trendEvidence(id: string) {
  return {
    months: data.months,
    ...projects[id],
    issues: maintenanceRecord(id)?.followUp ?? null,
    issueFollowUpDays: data.days,
    issueOutcomeOrder: ['neither', 'replyOnly', 'both', 'closureOnly'],
  }
}

function Columns({
  labels,
  series,
  title,
  denominator,
}: {
  labels: string[]
  series: Series[]
  title: string
  denominator?: number
}) {
  const [index, setIndex] = useState<number | null>(null)
  const available = series.filter((s) => s.values?.some((n) => n !== null))
  if (!available.length) return <p>No complete observations for this period.</p>
  const describe = (i: number) =>
    `${labels[i]} · ${available.map((s) => `${s.label}: ${fmt(s.values![i])}`).join(' · ')}`
  return (
    <figure className="history-plot" aria-label={title} onMouseLeave={() => setIndex(null)}>
      {available.map(({ label, values, tone }) => {
        const counts = values!
        const peak = denominator ?? Math.max(...counts.map((n) => n ?? 0))
        const missing = counts.filter((n) => n === null).length
        return (
          <div key={label} className={`history-series ${tone}`}>
            <div className="history-heading">
              <strong>{label}</strong>
              <span>
                {denominator
                  ? `${counts.at(-1)} of ${denominator} by day 365`
                  : `${fmt(sum(counts))} total${missing ? ` · ${counts.length - missing}/${counts.length} months` : ''}`}
              </span>
            </div>
            {peak > 0 ? (
              <div className="history-bars" aria-hidden="true">
                <div className="history-scale">
                  <span>{fmt(peak)}</span>
                  <span>0</span>
                </div>
                {counts.map((n, i) => (
                  <div
                    key={labels[i]}
                    className={index === i ? 'highlight' : ''}
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => setIndex(i)}
                    title={describe(i)}
                  >
                    {n === null ? (
                      <span>–</span>
                    ) : n === 0 ? (
                      <i className="zero" />
                    ) : (
                      <i style={{ height: `${(100 * n) / peak}%` }} />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p>No events observed in the covered period.</p>
            )}
          </div>
        )
      })}
      <div className="history-axis">
        {labels.map((label, i) => (
          <button
            key={label}
            aria-label={describe(i)}
            onFocus={() => setIndex(i)}
            onMouseEnter={() => setIndex(i)}
            onClick={() => setIndex(i)}
            onBlur={() => setIndex(null)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setIndex(null)
            }}
          >
            {labels.length === 12 ? (
              <>
                <span>{label.slice(0, 3)}</span>
                <b>{label[0]}</b>
              </>
            ) : (
              label
            )}
          </button>
        ))}
      </div>
      <figcaption aria-live="polite">
        {index === null
          ? `Select a ${labels.length === 12 ? 'month' : denominator ? 'day' : 'year'} to inspect all counts.`
          : describe(index)}
      </figcaption>
      <details>
        <summary>Exact counts</summary>
        <Table
          label={title}
          columns={[
            denominator ? 'Follow-up' : labels.length === 12 ? 'Month' : 'Year',
            ...available.map((s) => s.label),
          ]}
          rows={labels.map((label, i) => [label, ...available.map((s) => fmt(s.values![i]))])}
        />
      </details>
    </figure>
  )
}

export function Trends({
  id,
  years,
  publication,
}: {
  id: string
  years?: Years | null
  publication?: string
}) {
  const t = trendEvidence(id)
  const [annual, setAnnual] = useState(false)
  const historical = annual && years
  const series: Series[] = [
    {
      label: 'Commits',
      values: historical ? historical.map((y) => y.commits) : t.commits,
      tone: 'blue',
    },
    {
      label: 'Issue replies',
      values: historical ? historical.map((y) => y.replies) : t.replies,
      tone: 'orange',
    },
  ]
  if (!historical) series.push({ label: 'Bioconda downloads', values: t.downloads, tone: 'slate' })
  return (
    <div className="tool-trends">
      {years && (
        <div className="history-switch" role="group" aria-label="Activity period">
          <button aria-pressed={!annual} onClick={() => setAnnual(false)}>
            Monthly
          </button>
          <button aria-pressed={annual} onClick={() => setAnnual(true)}>
            After publication
          </button>
        </div>
      )}
      <h3>
        {historical
          ? `Five years from ${publication?.slice(0, 7)}`
          : 'November 2025 – October 2026'}
      </h3>
      <p>
        Each plot starts at zero and uses its own scale.{' '}
        {historical
          ? 'Year 1 begins in the publication month.'
          : 'Dashes indicate unavailable months.'}
      </p>
      {!historical && !t.commits && <p>Commit history unavailable.</p>}
      {!historical && !t.replies && (
        <p>
          Issue replies unavailable.{' '}
          {t.issuesEnabled === false ? 'GitHub Issues was disabled.' : ''}
        </p>
      )}
      <Columns
        key={String(annual)}
        title={historical ? 'Annual activity after publication' : 'Monthly activity and downloads'}
        labels={historical ? years.map((_, i) => `Year ${i + 1}`) : dates}
        series={series}
      />
      <p>
        Replies count comments by repository owners, members or collaborators on issues opened by
        others. Multiple replies can concern one issue.{' '}
        {!historical && 'Downloads include automated installations and dependencies.'}
      </p>
      {t.issues && (
        <>
          <h3>Issue replies and closures over time</h3>
          <p>
            Follow-up of the same {sum(t.issues[0])} sampled{' '}
            {sum(t.issues[0]) === 1 ? 'issue' : 'issues'} from opening. An issue can count in both
            plots. Closure does not establish resolution.
          </p>
          <Columns
            title="Cumulative issue outcomes"
            labels={data.days.map((d) => `Day ${d}`)}
            denominator={sum(t.issues[0])}
            series={[
              {
                label: 'Issues with a reply',
                values: t.issues.map((v) => v[1] + v[2]),
                tone: 'orange',
              },
              {
                label: 'Issues with a closure',
                values: t.issues.map((v) => v[2] + v[3]),
                tone: 'blue',
              },
            ]}
          />
        </>
      )}
    </div>
  )
}
