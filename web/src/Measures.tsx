import { metricDefinitions as definitions } from './catalogue'
import { formatNumber, quantile } from './charts'
import { Bar, Resource, useParams } from './common'
import type { HistoryRow, Index } from './dataset'
import { softwareHref } from './projects'
import type { Dataset, SourceSnapshot } from './types'

const fields: Record<string, [keyof SourceSnapshot['metrics'], string]> = {
  production_lines: ['inventory', 'physical_lines'],
  maximum_file_lines: ['files', 'maximum'],
  percent_files_over_500: ['files', 'percent_over_500'],
  complexity_p90: ['complexity', 'percentile_90'],
  function_length_p90: ['functions', 'length_percentile_90'],
  documentation_coverage: ['documentation', 'coverage_percent'],
  duplication_percent: ['duplication', 'duplicated_line_percent'],
  dead_code_candidates: ['dead_code', 'candidate_count'],
}
function value(metrics: SourceSnapshot['metrics'], key: string) {
  const [group, name] = fields[key]
  const x = metrics[group]?.[name]
  return typeof x === 'number' && Number.isFinite(x) ? x : null
}
export function SourceValues({ snapshot }: { snapshot: SourceSnapshot }) {
  return (
    <dl>
      {Object.keys(fields).map((key) => (
        <div className="line row" key={key}>
          <dt>
            <details>
              <summary>{definitions[key].shortLabel}</summary>
              {definitions[key].explanation}
            </details>
          </dt>
          <dd>{formatNumber(value(snapshot.metrics, key), definitions[key].unit)}</dd>
        </div>
      ))}
    </dl>
  )
}
type Metrics = Dataset['aggregate']['metric_points']
const repoKeys = [
  'days_since_last_commit',
  'commits_last_12_months',
  'active_months_last_12_months',
  'days_since_latest_release',
]
const native = ['lint_findings_per_kloc', 'security_findings_per_kloc']
export function Measures({ d, mode, id }: { d: Index; mode: string; id?: string }) {
  const { params, change } = useParams()
  const history = mode === 'History',
    source = history || mode === 'Source'
  const keys =
    mode === 'Repository'
      ? repoKeys
      : mode === 'Dependencies'
        ? ['dependency_advisories']
        : history
          ? Object.keys(fields)
          : [...Object.keys(fields), ...native]
  const metric = keys.find((k) => k === params.get('metric')) ?? keys[0]
  const def = definitions[metric]
  const languages = id
    ? d.projects.find((p) => p.id === id)!.languages
    : Object.keys(d.aggregate.component_language_counts).sort()
  const language = languages.find((x) => x === params.get('language')) ?? languages[0]
  const eligible = id
    ? 1
    : source
      ? d.projects.filter((p) => p.languages.includes(language)).length
      : d.projects.length
  const [first, last] = [d.historical_snapshot_dates[0], d.snapshot_date]
  function trend(rows: HistoryRow[]) {
    const byDate = [...d.historical_snapshot_dates, last].map((date) => {
      const values = new Map<string, number>()
      for (const row of rows)
        if (row.language === language && row.date === date && (!id || id === row.id)) {
          const n = value(row.metrics, metric)
          if (n !== null) values.set(row.id, n)
        }
      return { date, values }
    })
    const matched = [...byDate[0].values.keys()].filter((k) => byDate.every((x) => x.values.has(k)))
    const median = (values: number[]) => (values.length ? quantile(values, 0.5) : null)
    const series = byDate.map(({ date, values }) => ({
      date,
      values,
      annual: median([...values.values()]),
      fixed: median(matched.map((k) => values.get(k)!)),
    }))
    const max = Math.max(1, ...series.flatMap((s) => [s.annual ?? 0, s.fixed ?? 0]))
    function reading(n: number | null) {
      return (
        <>
          {formatNumber(n, def.unit)}
          {n !== null && <Bar total={max} parts={[['PASS', n]]} />}
        </>
      )
    }
    return (
      <>
        <p>
          {first} to {last} · {language} · {eligible} currently listed {id ? 'tool' : 'tools'}. Annual
          membership can change. The matched group includes only tools measured every year (
          {matched.length}).
        </p>
        <div className="data-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th>Measured tools</th>
                <th>{id ? 'Value' : 'Annual median'}</th>
                {!id && <th>Matched median</th>}
              </tr>
            </thead>
            <tbody>
              {series.map(({ date, values, annual, fixed }) => (
                <tr key={date}>
                  <td>{date.slice(0, 4)}</td>
                  <td>
                    {id || !values.size ? (
                      values.size
                    ) : (
                      <details>
                        <summary>{values.size} tools</summary>
                        {[...values.entries()].map(([project, n]) => (
                          <p key={project}>
                            <a
                              href={`#/software/${project}?tab=History&language=${encodeURIComponent(language)}&metric=${metric}&back=${encodeURIComponent(location.hash.slice(1))}`}
                            >
                              {d.projects.find((p) => p.id === project)?.name}
                            </a>{' '}
                            · {formatNumber(n, def.unit)}
                            {matched.includes(project) ? ' · matched' : ''}
                          </p>
                        ))}
                      </details>
                    )}
                  </td>
                  <td>{reading(annual)}</td>
                  {!id && <td>{reading(fixed)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )
  }
  function observations(metrics: Metrics) {
    const pts = (metrics[metric] ?? []).filter((x) => !source || x.language === language)
    const analyzers = [...new Set(pts.flatMap((x) => (x.analyzer ? [x.analyzer] : [])))]
    const analyzer = analyzers.find((a) => a === params.get('analyzer')) ?? analyzers[0]
    const points = fields[metric]
      ? d.projects.flatMap((p) => {
          const s = p.source_snapshots.find((x) => x.language === language)
          const n = s && value(s.metrics, metric)
          return n == null ? [] : [{ project_id: p.id, value: n }]
        })
      : pts.filter((x) => !x.analyzer || x.analyzer === analyzer)
    const max = Math.max(1, ...points.map((x) => x.value))
    return (
      <>
        {analyzers.length > 0 && (
          <label>
            Analyzer
            <select value={analyzer} onChange={(e) => change({ analyzer: e.target.value })}>
              {analyzers.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
        )}
        <p>
          {points.length} of {eligible} tools measured · {eligible - points.length} unavailable
          {source ? ` · ${language} components` : ''}.{' '}
          {native.includes(metric) &&
            'Analyzer versions and settings may differ. Values are individual observations only.'}
        </p>
        <div className="observations">
          <table>
            <thead>
              <tr>
                <th>Software</th>
                <th>{native.includes(metric) ? 'Analyzer' : 'Scale'}</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {points.map((x) => (
                <tr key={x.project_id}>
                  <td>
                    <a
                      href={`#/software/${x.project_id}?tab=${mode}&back=${encodeURIComponent(location.hash.slice(1))}`}
                    >
                      {d.projects.find((p) => p.id === x.project_id)?.name}
                    </a>
                  </td>
                  <td>
                    {native.includes(metric) ? (
                      analyzer
                    ) : (
                      <Bar parts={[['PASS', x.value]]} total={max} />
                    )}
                  </td>
                  <td>{formatNumber(x.value, def.unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )
  }
  return (
    <section className="panel measures">
      <h2>
        {history
          ? 'Source history'
          : mode === 'Repository'
            ? 'Maintenance activity'
            : source
              ? 'Source measurements'
              : 'Advisories returned'}
      </h2>
      <div className="controls">
        <label>
          Measurement
          <select value={metric} onChange={(e) => change({ metric: e.target.value, analyzer: '' })}>
            {keys.map((k) => (
              <option key={k} value={k}>
                {definitions[k].label}
              </option>
            ))}
          </select>
        </label>
        {source && (
          <label>
            Component language
            <select
              value={language}
              onChange={(e) => change({ language: e.target.value, analyzer: '' })}
            >
              {languages.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p>{def.explanation}</p>
      {history ? (
        <Resource<HistoryRow[]> path={`${d.version}/history`}>{trend}</Resource>
      ) : (
        <Resource<Metrics> path={`${d.version}/metrics`}>{observations}</Resource>
      )}
      {source && !id && (
        <>
          <h3>Primary implementation language</h3>
          <div className="legend">
            {Object.entries(d.aggregate.primary_language_counts).map(([primaryLanguage, n]) => (
              <a key={primaryLanguage} href={softwareHref({ primaryLanguage })}>
                {primaryLanguage} · {n}
              </a>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
