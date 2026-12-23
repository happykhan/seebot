import { useMemo } from 'react'
import { useParams } from './common'
import { describeRule, ruleDocumentationUrl, severityClass } from './catalogue'
import type { AggregateRule } from './types'
import { SelectField } from './ui'

type SortKey = 'language' | 'analyzer' | 'rule' | 'native_severity' | 'project_count' | 'count'

export function FindingsTable({ rows }: { rows: AggregateRule[] }) {
  const { params, change } = useParams()
  const kind = params.get('kind') === 'security' ? 'security' : 'lint'
  const query = params.get('rule') ?? ''
  const sortKey = (params.get('sort') || 'count') as SortKey
  const descending = params.get('order') !== 'asc'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1') || 1)
  const setPage = (n: number) => change({ page: String(n) })
  const profiles = [
    ...new Set(rows.filter((r) => r.kind === kind).map((r) => `${r.language} / ${r.analyzer}`)),
  ].sort()
  const profile = profiles.find((p) => p === params.get('profile')) ?? profiles[0]
  const pageSize = 15
  const visible = useMemo(
    () =>
      rows
        .filter((row) => {
          const description = describeRule(row.analyzer, row.rule)
          return (
            row.kind === kind &&
            `${row.language} / ${row.analyzer}` === profile &&
            `${row.language} ${row.analyzer} ${row.rule} ${row.native_severity ?? ''} ${description}`
              .toLowerCase()
              .includes(query.toLowerCase())
          )
        })
        .sort((a, b) => {
          const left = a[sortKey] ?? ''
          const right = b[sortKey] ?? ''
          const comparison =
            typeof left === 'number' && typeof right === 'number'
              ? left - right
              : String(left).localeCompare(String(right))
          return descending ? -comparison : comparison
        }),
    [descending, kind, query, rows, sortKey, profile],
  )
  const pages = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, pages)
  const paged = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const sort = (key: SortKey) => {
    change({ sort: key, order: sortKey === key && !descending ? 'desc' : 'asc', page: '' })
  }
  const heading = (label: string, key: SortKey) => (
    <button type="button" onClick={() => sort(key)}>
      {label}
      <span>{sortKey === key ? (descending ? '↓' : '↑') : '↕'}</span>
    </button>
  )

  return (
    <>
      <div className="table-controls">
        <label className="search-field">
          <span>Search findings</span>
          <input
            type="search"
            value={query}
            onChange={(event) => change({ rule: event.target.value, page: '' }, true)}
            placeholder="Rule or description"
          />
        </label>
        <SelectField
          label="Language / analyzer"
          value={profile}
          onChange={(e) => change({ profile: e.target.value, page: '' })}
        >
          {profiles.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </SelectField>
        <SelectField
          label="Finding type"
          value={kind}
          onChange={(event) => change({ kind: event.target.value, profile: '', page: '' })}
        >
          <option value="lint">Code style and maintainability</option>
          <option value="security">Source security</option>
        </SelectField>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{heading('Language', 'language')}</th>
              <th>{heading('Analyzer', 'analyzer')}</th>
              <th>{heading('Rule', 'rule')}</th>
              <th>{heading('Severity', 'native_severity')}</th>
              <th>{heading('Software', 'project_count')}</th>
              <th>{heading('Findings', 'count')}</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((row) => (
              <tr key={`${row.kind}-${row.language}-${row.analyzer}-${row.rule}`}>
                <td>{row.language}</td>
                <td>{row.analyzer}</td>
                <td>
                  <details>
                    <summary>
                      <code>{row.rule}</code>
                    </summary>
                    <p>{describeRule(row.analyzer, row.rule)}</p>
                    {ruleDocumentationUrl(row.analyzer, row.rule) && (
                      <a
                        href={ruleDocumentationUrl(row.analyzer, row.rule) ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open analyzer documentation ↗
                      </a>
                    )}
                  </details>
                </td>
                <td>
                  <span className={`severity-badge ${severityClass(row.native_severity)}`}>
                    {row.native_severity ?? 'Unspecified'}
                  </span>
                </td>
                <td>
                  <details>
                    <summary>{row.project_count} tools</summary>
                    {row.projects.map((id) => (
                      <p key={id}>
                        <a
                          href={`#/software/${encodeURIComponent(id)}?tab=Source&back=${encodeURIComponent(location.hash.slice(1))}`}
                        >
                          {id}
                        </a>
                      </p>
                    ))}
                  </details>
                </td>
                <td>{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pagination">
        <span>
          {visible.length} rules · page {currentPage} of {pages}
        </span>
        <div>
          <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
            Previous
          </button>
          <button disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>
            Next
          </button>
        </div>
      </div>
    </>
  )
}
