import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import summary from './censusSummary.json'
import directory from './censusIndex.json'

const files = JSON.parse(
  gunzipSync(readFileSync(`study-data/${summary.release}.json.gz`)).toString(),
)

test('Released pointers and the two cohort identities reconcile', () => {
  for (const name of ['paper', 'latest']) {
    const pointer = JSON.parse(readFileSync(`site/releases/${name}.json`, 'utf8'))
    const zip = readFileSync(`site/releases/${pointer.release}/evidence.zip`)
    expect(createHash('sha256').update(zip).digest('hex')).toBe(pointer.sha256)
    if (name === 'latest') expect(pointer.release).toBe(summary.release)
  }
  expect(directory.filter((x) => x.eligible === 'eligible')).toHaveLength(1319)
  expect(directory.filter((x) => x.eligible === 'unresolved')).toHaveLength(979)
  const table = readFileSync('site/Seebot-Table-S1.csv', 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  expect(table).toHaveLength(2299)
  const decisions = new Map(table.slice(1).map(row => {
    const [name, included] = row.split(',')
    return [name, included] as const
  }))
  for (const x of directory.filter(x => ['original','additional'].includes(x.cohort))) {
    expect(decisions.get(x.id)).toBe(x.eligible === 'eligible' ? 'Yes' : 'No')
  }
  expect(directory.filter((x) => x.cohort === 'supplement')).toHaveLength(282)
  expect(directory.filter((x) => x.cohort === 'pilot')).toHaveLength(28)
  expect(directory.filter((x) => files[x.id].separateRepository).map((x) => x.id)).toEqual([
    'crisprme',
  ])
  expect(files.crisprme.history.revision).toBe(files.crisprme.lint.revision)
  expect(files.crisprme.history.repoId).not.toBe(files.crisprme.repository.repoId)
  expect(files.hhsuite.command.language).toBe('c')
})

test('All routes have an individual redacted report, with no shared repository double counting', () => {
  const names = new Set(directory.map((x) => x.id))
  expect(names.size).toBe(directory.length)
  expect(Object.keys(files).sort()).toEqual([...names].sort())
  const repos = new Map()
  let recorded = 0,
    missing = 0,
    complete = 0
  const candidates = directory.filter((x) => ['original', 'additional'].includes(x.cohort))
  expect(candidates).toHaveLength(2298)
  for (const e of directory) {
    const r = files[e.id]
    expect(r.package).toBe(e.id)
    expect(r.release).toBe(summary.release)
    expect(JSON.stringify(r)).not.toMatch(
      /\/Users\/|\/well\/aanensen|docs\.google\.com|matching_july|july_url|ghp_[a-z0-9]{30}/i,
    )
    expect(r.downloads).toHaveLength(12)
    if (!candidates.includes(e)) continue
    if (!r.repository) missing++
    else {
      expect(r.shared).toContain(e.id)
      repos.set(r.repository.repoId, r.repository)
    }
    if (!r.downloads.includes(null)) complete++
    for (const n of r.downloads) if (n !== null) recorded += n
  }
  expect([repos.size, missing, complete, recorded]).toEqual([2078, 176, 1842, 35110959])
  for (const row of summary.documents) {
    const values = [...repos.values()].flatMap((r) => {
      const lines = r.documents.readme.lines ?? {}
      if (row.item in lines) return [!!lines[row.item]]
      if (row.item in (r.files ?? {})) return [!!r.files[row.item]]
      return []
    })
    expect(values.length).toBe(Number(row.assessed))
    expect(values.filter(Boolean).length).toBe(Number(row.yes))
  }
})

test('Inert control comparisons use one common set and observed exits only', () => {
  const sample = directory.map((e) => files[e.id].controls).filter((c) => c?.[0]?.matched)
  expect(sample).toHaveLength(31)
  for (const row of summary.controls.filter((x) => x.subset === 'matched')) {
    const selected = sample.map((c) => c.find((x: { scenario: string }) => x.scenario === row.case))
    expect(
      selected.every((x) => x.status === 'OBSERVED' && x.matched && Number.isInteger(x.exit)),
    ).toBe(true)
    expect(selected.filter((x) => x.exit !== 0)).toHaveLength(+row.nonzero)
  }
})
