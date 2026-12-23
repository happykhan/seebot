import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import { filterSoftware } from './projects'
import type { Dataset } from './types'
const d: Dataset = JSON.parse(readFileSync('public/data/dataset.json', 'utf8'))
it('reconciles every robustness count against independent probes and filters', () => {
  const expected = [
    [39, 7, 8, 16],
    [27, 19, 9, 15],
    [15, 15, 23, 17],
    [20, 26, 9, 15],
    [11, 35, 9, 15],
    [55, 15, 0, 0],
    [34, 12, 0, 24],
    [8, 20, 0, 42],
  ]
  expect(d.projects).toHaveLength(70)
  expect(d.aggregate.robustness).toHaveLength(expected.length)
  d.aggregate.robustness.forEach(({ check_id, statuses }, i) => {
    const probes = d.projects.map((p) => p.contracts.find((c) => c.check_id === check_id)!.probes)
    expect(probes.every((rows) => rows.length === 1)).toBe(true)
    const counts = ['PASS', 'FAIL', 'NOT_RUN', 'NOT_APPLICABLE'].map((outcome) => {
      const truth = d.projects.filter((_, j) => probes[j][0].status === outcome)
      expect(filterSoftware(d.projects, { robustness: check_id, outcome }).map((p) => p.id)).toEqual(
        truth.map((p) => p.id),
      )
      expect(statuses[outcome] ?? 0).toBe(truth.length)
      return truth.length
    })
    expect(counts).toEqual(expected[i])
  })
})
it('distinguishes primary languages, components, missing checks and dependency coverage', () => {
  for (const [primaryLanguage, n] of Object.entries(d.aggregate.primary_language_counts))
    expect(filterSoftware(d.projects, { primaryLanguage })).toHaveLength(n)
  for (const [language, n] of Object.entries(d.aggregate.component_language_counts))
    expect(filterSoftware(d.projects, { language })).toHaveLength(n)
  for (const [practice, n] of Object.entries(d.aggregate.repository_practice_counts)) {
    expect(filterSoftware(d.projects, { practice, outcome: 'pass' })).toHaveLength(n)
    expect(filterSoftware(d.projects, { practice, outcome: 'fail' })).toHaveLength(70 - n)
  }
  for (const [dependencyCoverage, n] of Object.entries(d.aggregate.dependency_coverage_counts))
    expect(filterSoftware(d.projects, { dependencyCoverage })).toHaveLength(n)
  expect(filterSoftware(d.projects, { robustness: 'CLI-VERSION-001', outcome: 'missing' })).toHaveLength(
    11,
  )
  expect(d.projects.filter((p) => !p.source_snapshots.length)).toHaveLength(10)
  expect(d.projects.filter((p) => p.contracts.some((c) => c.status === 'FAIL'))).toHaveLength(60)
  expect(filterSoftware(d.projects, { exemplar: 'dependencies' })).toHaveLength(14)
})
