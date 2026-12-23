// The full release remains downloadable. Build small immutable views for Pages.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const { projects, aggregate, ...meta } = JSON.parse(readFileSync('public/data/dataset.json', 'utf8'))
const files = new Map()
function save(key, value) {
  if (!/^[\w.-]+$/.test(key) || files.has(key)) throw new Error(`Invalid view name: ${key}`)
  const json = JSON.stringify(value)
  files.set(key, json)
}
const history = []
const index = projects.map((p) => {
  const { id, name, description, category, tags, primary_language, languages, labels } = p
  const source = p.results.filter((x) => x.domain === 'source')
  const snapshots = p.source_snapshots.map((s) => {
    const rows = source.filter(
      (x) => x.snapshot_date === s.snapshot_date && x.source_component_id?.split(':')[0] === s.language,
    )
    const metrics = {}
    for (const [key, check] of Object.entries({
      inventory: 'INVENTORY',
      files: 'FILE-LENGTH',
      functions: 'FUNCTION-STRUCTURE',
      complexity: 'COMPLEXITY',
      documentation: 'DOCUMENTATION',
      duplication: 'DUPLICATION',
      dead_code: 'DEAD-CODE',
    })) {
      const row = rows.find((x) => x.check_id === `SRC-${check}-001`)
      if (row?.status !== 'OBSERVED') continue
      const observed = row.observed
      if (!observed || typeof observed !== 'object') continue
      if (
        key === 'documentation' &&
        (!(observed.documentable_functions > 0) ||
          observed.coverage_percent > 100 ||
          observed.coverage_percent < 0)
      )
        continue
      if (['functions', 'complexity'].includes(key) && !(s.metrics.functions?.function_count > 0))
        continue
      if (key === 'files' && !(s.metrics.inventory?.files > 0)) continue
      if (key === 'duplication' && !(s.metrics.inventory?.physical_lines > 0)) continue
      metrics[key] = Object.fromEntries(
        Object.entries(observed).filter(([, v]) => Number.isFinite(v) && v >= 0),
      )
    }
    const snapshot = { ...s, metrics }
    history.push({ id, language: s.language, date: s.snapshot_date, metrics })
    return snapshot
  })
  const { results, ...report } = p
  save(id, { ...report, source_snapshots: snapshots })
  const { coverage_status, runtime_advisory_count } = p.dependency_advisories.observed
  return {
    id,
    name,
    description,
    category,
    tags,
    primary_language,
    languages,
    labels,
    repository: { practices: p.repository.practices, snapshot_date: meta.snapshot_date },
    contracts: p.contracts.map(({ check_id, status }) => ({ check_id, status })),
    source_snapshots: snapshots
      .filter((s) => s.snapshot_date === meta.snapshot_date)
      .map(({ snapshot_date, status, metrics, language }) => ({
        snapshot_date,
        status,
        metrics,
        language,
      })),
    dependency_advisories: { observed: { coverage_status, runtime_advisory_count } },
  }
})
const { native_rules, metric_points, ...counts } = aggregate
// Rates require an observed analyzer and a nonzero production denominator.
for (const kind of ['lint', 'security']) {
  const key = `${kind}_findings_per_kloc`
  metric_points[key] = (metric_points[key] ?? []).filter((point) => {
    const project = projects.find((p) => p.id === point.project_id)
    const snapshot = project?.source_snapshots.find(
      (s) => s.snapshot_date === meta.snapshot_date && s.language === point.language,
    )
    return (
      snapshot?.metrics.inventory?.physical_lines > 0 &&
      snapshot.native_findings.some(
        (f) =>
          f.kind === kind &&
          f.analyzer === point.analyzer &&
          f.status === 'OBSERVED' &&
          f.findings_per_kloc === point.value,
      )
    )
  })
}
save('history', history)
save('findings', native_rules)
save('metrics', metric_points)
save('index', { ...meta, projects: index, aggregate: counts })
const hash = createHash('sha256')
for (const [name, json] of files) hash.update(name).update(json)
const version = hash.digest('hex').slice(0, 20)
const dir = `public/data/views/${version}`
mkdirSync(dir, { recursive: true })
for (const [name, json] of files) writeFileSync(`${dir}/${name}.json`, json)
const manifest = JSON.stringify({ version })
writeFileSync('public/data/views/manifest.json', manifest)
const initialBytes = gzipSync(files.get('index')).length + gzipSync(manifest).length
if (initialBytes > 300000) throw new Error(`Initial data budget exceeded: ${initialBytes}`)
console.log(`${projects.length} reports, ${version}, initial data ${initialBytes} bytes gzipped`)
