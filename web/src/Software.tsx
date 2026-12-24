import { useLayoutEffect, useRef } from 'react'
import { contractCatalogue } from './catalogue'
import { Copy, dateLabel, deps, Resource, statuses, Tabs, useParams } from './common'
import type { DirectoryEntry, Index } from './dataset'
import { Measures, SourceValues } from './Measures'
import { filterSoftware, softwareHref, type SoftwareFilters } from './projects'
import { AdvisoryTable, failureExplanation, RuleRows } from './Reference'
import type { ProjectSummary } from './types'
import { maintenanceRecord } from './maintenanceRecords'

const sections = ['Repository', 'Usage', 'Source', 'History', 'Dependencies']
const positions = new Map<string, { id: string; top: number }>()
function Report({ p, d, back }: { p: ProjectSummary; d: Index; back: string }) {
  const { params, change } = useParams()
  const tab = sections.find((t) => t === params.get('tab')) ?? 'Usage'
  const check = params.get('check')
  const selected = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (selected.current && selected.current.getBoundingClientRect().bottom > innerHeight - 120)
      selected.current.scrollIntoView({ block: 'center' })
  }, [p.id, check])
  const repo = p.repository
  const maintenance = maintenanceRecord(p.id)
  const coverage = p.dependency_advisories.observed
  const advisories = Array.isArray(coverage.runtime_advisories) ? coverage.runtime_advisories : []
  const snapshots = p.source_snapshots.filter((x) => x.snapshot_date === d.snapshot_date)
  const counts = Object.entries(statuses)
    .map(([s, label]) => [p.contracts.filter((c) => c.status === s).length, label])
    .filter(([n]) => n)
  const missing = Object.keys(contractCatalogue).filter(
    (k) => !p.contracts.some((c) => c.check_id === k),
  )
  return (
    <>
      <article className="panel report">
        <div className="row">
          <a href={`#${back}`}>← Back to {back.startsWith('/explore') ? 'Explore' : 'search'}</a>
          <Copy />
        </div>
        <h1>{p.name}</h1>
        <p>{p.description}</p>
        <div><a href={`#/usability?tool=${p.id}`}>Usability record · July 2026 pilot</a></div>
        {maintenance && (
          <a href={`#/study?tool=${encodeURIComponent(p.id)}`}>Stewardship record</a>
        )}
        <div className="mobilefacts">
          {p.installation.version} · {dateLabel(d.snapshot_date)} ·{' '}
          {d.methodology.canonical_platform}
        </div>
        <Tabs items={sections} active={tab} onSelect={(tab) => change({ tab, check: '' })} />
        {tab === 'Usage' && (
          <>
            <h2>Command-line behaviour</h2>
            <p>
              {counts.map(([n, label]) => `${n} ${label}`).join(' · ')}
              {missing.length ? ` · ${missing.length} missing` : ''}
            </p>
            {p.contracts.map((c) => {
              const open = c.check_id === check
              const entry = contractCatalogue[c.check_id]
              return (
                <section key={c.check_id} className="contract">
                  <button
                    ref={open ? selected : null}
                    className="row"
                    aria-expanded={open}
                    onClick={() => change({ check: open ? '' : c.check_id })}
                  >
                    <b>{entry?.label ?? c.label}</b>
                    <span className={'status ' + c.status}>{statuses[c.status]}</span>
                    <span aria-hidden="true">{open ? '−' : '+'}</span>
                  </button>
                  {open && (
                    <div className="evidence">
                      <b>Expected</b>
                      <p>{entry?.expectation ?? c.label}</p>
                      {c.probes.map((x) => (
                        <div key={x.probe_id}>
                          <strong>{statuses[x.status]}</strong>
                          {x.command && <pre>{x.command.join(' ')}</pre>}
                          <p>{failureExplanation(x, c.check_id)}</p>
                          {x.observed.exit_code != null && (
                            <p>
                              Exit code {String(x.observed.exit_code)} · Standard error:{' '}
                              {x.observed.stderr_bytes == null
                                ? 'unavailable'
                                : `${x.observed.stderr_bytes} bytes`}
                            </p>
                          )}
                          <details>
                            <summary>View recorded evidence</summary>
                            <pre>
                              {JSON.stringify(
                                {
                                  check: c.check_id,
                                  probe: x.probe_id,
                                  observed: x.observed,
                                  output: x.output,
                                  paths: x.evidence,
                                },
                                null,
                                2,
                              )}
                            </pre>
                          </details>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )
            })}
            {missing.map((k) => (
              <p key={k}>{contractCatalogue[k].label}: no recorded check.</p>
            ))}
          </>
        )}
        {tab === 'Repository' && (
          <>
            <h2>Repository practices</h2>
            {Object.entries(repo.practices).map(([practice, v]) => (
              <a
                key={practice}
                className="line row"
                href={softwareHref({ practice, outcome: v ? 'pass' : 'fail' })}
              >
                {practice}
                <b>{v ? 'Detected' : 'Not detected'}</b>
              </a>
            ))}
            <h3>Maintenance activity</h3>
            <p>Activity is descriptive. Stable projects may need few changes.</p>
            {Object.entries({ ...repo.activity, ...repo.releases })
              .filter(([k]) => !k.startsWith('github_api'))
              .map(([k, v]) => (
                <div key={k} className="row line">
                  {k.replaceAll('_', ' ')}
                  <b>{String(v ?? 'Unavailable')}</b>
                </div>
              ))}
          </>
        )}
        {tab === 'History' && <Measures mode="History" d={d} id={p.id} />}
        {tab === 'Source' && (
          <>
            <h2>Source measurements</h2>
            {!snapshots.length && <p>No source snapshot was recorded for this tool.</p>}
            {snapshots.map((s) => (
              <section key={s.language}>
                <h3>
                  {s.language} · {dateLabel(s.snapshot_date)}
                </h3>
                <SourceValues snapshot={s} />
                {s.native_findings.map((f, i) => (
                  <details key={i}>
                    <summary>
                      {f.analyzer ?? f.kind} ·{' '}
                      {f.status === 'OBSERVED'
                        ? `${f.finding_count ?? 'Unknown'} findings`
                        : statuses[f.status]}
                    </summary>
                    <p>{f.reason ?? 'Analyzer findings require review.'}</p>
                    <RuleRows analyzer={f.analyzer ?? ''} rules={f.rules ?? []} />
                  </details>
                ))}
              </section>
            ))}
          </>
        )}
        {tab === 'Dependencies' && (
          <>
            <h2>Runtime dependency advisories</h2>
            <p>
              {deps[String(coverage.coverage_status)] ?? 'Coverage unavailable'}.{' '}
              {coverage.coverage_status === 'runtime_scanned'
                ? `${coverage.runtime_advisory_count ?? 'Unknown'} advisories returned. An advisory does not establish exploitability.`
                : 'No runtime advisory conclusion is available.'}
            </p>
            {advisories.length > 0 && <AdvisoryTable rows={advisories} />}
            <details>
              <summary>Dependency sources and coverage</summary>
              <pre>{JSON.stringify({ ...coverage, runtime_advisories: undefined }, null, 2)}</pre>
            </details>
          </>
        )}
      </article>
      <aside>
        <section className="panel">
          <h2>Assessment details</h2>
          <dl>
            {[
              ['Installed version', p.installation.version],
              ['Reviewed', dateLabel(d.snapshot_date)],
              ['Platform', d.methodology.canonical_platform],
              ['Repository commit', repo.snapshot_commit?.slice(0, 10)],
              ['Executable', p.primary_executable],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v ?? 'Unavailable'}</dd>
              </div>
            ))}
          </dl>
          <a href={repo.url}>Open repository ↗</a>
        </section>
        <section className="panel">
          <h2>Interpretation</h2>
          <p>
            These observations describe the reviewed version. They do not assess scientific
            accuracy.
          </p>
          <a href={`#/guidance?section=${[1, 3, 2, 2, 4][sections.indexOf(tab)]}`}>
            {tab} guidance →
          </a>
        </section>
      </aside>
    </>
  )
}

export function Software({ d, id }: { d: Index; id?: string }) {
  const { params, change } = useParams()
  const requested = params.get('back')
  const back =
    id && requested && /^\/(projects|software|explore)(\?|$)/.test(requested)
      ? requested
      : '/software'
  const filters: SoftwareFilters = Object.fromEntries(
    id ? new URLSearchParams(back.startsWith('/explore') ? '' : back.split('?')[1]) : params,
  )
  const railQuery = params.get('rail') ?? ''
  if (id && railQuery) filters.query = railQuery
  const visible = filterSoftware(d.projects, filters).sort((a, b) => a.name.localeCompare(b.name))
  const project = d.projects.find((p) => p.id === id)
  const list = useRef<HTMLDivElement>(null)
  const key = '/software' + (params.size ? '?' + params.toString() : '')
  useLayoutEffect(() => {
    if (id) {
      const rail = list.current
      const active = rail?.querySelector<HTMLElement>('[aria-current]')
      if (rail && active && active.offsetHeight) {
        const rows = Math.floor(rail.clientHeight / active.offsetHeight)
        const index = Array.from(rail.children).indexOf(active)
        rail.scrollTop = Math.max(0, index - Math.floor(rows / 2)) * active.offsetHeight
      }
      window.scrollTo(0, 0)
    } else {
      const last = positions.get(key)
      if (last) {
        document.getElementById(`entry-${last.id}`)?.focus({ preventScroll: true })
        window.scrollTo(0, last.top)
        positions.delete(key)
      } else window.scrollTo(0, 0)
    }
  }, [id, id ? '' : key])
  if (id && !project)
    return (
      <p>
        Software report not found. <a href="#/software">Open software directory</a>
      </p>
    )
  const link = (item: DirectoryEntry) => {
    const next = new URLSearchParams({ back: id ? back : key })
    if (railQuery) next.set('rail', railQuery)
    const check = id ? params.get('check') : filters.robustness
    if (check) next.set('check', check)
    if (id && params.get('tab')) next.set('tab', params.get('tab')!)
    else if (filters.practice || filters.dependencyCoverage || filters.exemplar)
      next.set(
        'tab',
        filters.dependencyCoverage || filters.exemplar === 'dependencies'
          ? 'Dependencies'
          : filters.exemplar === 'source'
            ? 'Source'
            : filters.exemplar === 'usage'
              ? 'Usage'
              : 'Repository',
      )
    return (
      <a
        id={`entry-${item.id}`}
        key={item.id}
        href={`#/software/${item.id}?${next}`}
        aria-current={item.id === id ? 'page' : undefined}
        onClick={() => {
          if (!id) positions.set(key, { id: item.id, top: scrollY })
        }}
      >
        <b>{item.name}</b>
        {!id && (
          <>
            <span>{item.description}</span>
            <small>{item.languages.join(' · ')}</small>
          </>
        )}
      </a>
    )
  }
  const label = filters.robustness
    ? `${contractCatalogue[filters.robustness]?.label ?? filters.robustness} · ${filters.outcome?.replaceAll('_', ' ')}`
    : filters.practice
      ? `${filters.practice} · ${filters.outcome === 'pass' ? 'detected' : 'not detected'}`
      : filters.primaryLanguage
        ? `Primary language: ${filters.primaryLanguage}`
        : filters.dependencyCoverage
          ? deps[filters.dependencyCoverage]
          : (filters.tag ?? filters.exemplar)
  const [q, search] = [filters.query ?? '', (query: string) => change({ query }, true)]
  return (
    <div className={id ? 'workspace' : 'directory'}>
      <section className={id ? 'rail' : ''}>
        <div className="row">
          {id ? <h2>Software</h2> : <h1>Software directory</h1>}
          <strong aria-live="polite">{visible.length} tools</strong>
        </div>
        {!id ? (
          <>
            <div className="controls">
              <label>
                Search
                <input
                  type="search"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Software, format or category"
                />
              </label>
              {(['language', 'category'] as const).map((k) => (
                <label key={k}>
                  {k === 'language' ? 'Component language' : 'Category'}
                  <select
                    value={filters[k] ?? ''}
                    onChange={(e) => change({ [k]: e.target.value })}
                  >
                    <option value="">All</option>
                    {Object.keys(
                      k === 'language'
                        ? d.aggregate.component_language_counts
                        : d.aggregate.category_counts,
                    )
                      .sort()
                      .map((v) => (
                        <option key={v} value={v}>
                          {v.replaceAll('_', ' ')}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
              <a href="#/software">Clear filters</a>
            </div>
            {label && <p className="filter">{label}</p>}
          </>
        ) : (
          <>
            <input
              type="search"
              aria-label="Search this list"
              placeholder="Search this list"
              value={railQuery}
              onChange={(e) => change({ rail: e.target.value }, true)}
            />
            <a href={`#${back}`}>Change filters</a>
          </>
        )}
        {!visible.length && (
          <p>
            No matching software. <a href="#/software">Show all tools</a>
          </p>
        )}
        <div className="list" ref={list}>
          {visible.map(link)}
        </div>
      </section>
      {project && (
        <Resource<ProjectSummary> path={`${d.version}/${project.id}`}>
          {(p) => <Report p={p} d={d} back={back} />}
        </Resource>
      )}
    </div>
  )
}
