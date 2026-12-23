import { expect, test } from 'vitest'
import data from './usability.json'
import repeat from './refresh.json'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const { common, python } = data
test('December discovery stays separate from the complete July cohort', () => {
  expect(repeat.map((r) => r.project).sort()).toEqual(common.map((r) => r.id).sort())
  for (const r of repeat) {
    expect(r.lock).toMatch(/^[a-f0-9]{64}$/)
    expect(r.probes.map((p) => p.probe)).toEqual(expect.arrayContaining(['help', 'invalid']))
    for (const p of r.probes) {
      expect(p.stdout_sha256).toMatch(/^[a-f0-9]{64}$/)
      expect(p.stderr_sha256).toMatch(/^[a-f0-9]{64}$/)
      expect(p).not.toHaveProperty('command')
    }
  }
})
test('Python lint denominators exclude partial reports and retain configuration coverage', () => {
  expect(data.lintRecords).toHaveLength(294)
  expect(data.lint.filter((r) => r.assessed === '15')).toHaveLength(11)
  expect(data.lint.filter((r) => r.assessed === '21')).toHaveLength(3)
  expect(data.lint.find((r) => r.rule === 'E501')).toMatchObject({
    projects: '1',
    partial: '5',
    missing: '1',
    median_per_kloc: '26.28',
  })
  for (const row of data.lint) {
    const records = data.lintRecords.filter((r) => r.rule === row.rule)
    const assessed = records.filter((r) => r.coverage === 'OBSERVED')
    expect(records.filter((r) => r.meets_criterion === '')).toHaveLength(21 - assessed.length)
    const met = assessed.filter((r) =>
      row.source === 'repository' ? !!r.reference : r.count === '0',
    )
    expect(met.map((r) => r.project)).toEqual(
      records.filter((r) => r.meets_criterion === 'True').map((r) => r.project),
    )
    expect(met).toHaveLength(Number(row.projects))
  }
})
test('July export matches the corrected site dataset and completed subset', () => {
  expect(createHash('sha256').update(readFileSync('public/data/dataset.json')).digest('hex')).toBe(
    data.sha256['dataset.json'],
  )
  expect(common).toHaveLength(70)
  const matched = common.filter((p) => p.column)
  expect(matched).toHaveLength(45)
  expect(data.scenarios).toEqual([
    'MISSING-INPUT',
    'EMPTY-INPUT',
    'MALFORMED-INPUT',
    'WRONG-FORMAT',
  ])
  expect(
    data.scenarios.map((_, i) => matched.filter((p) => p.results[i] === 'PASS').length),
  ).toEqual([38, 27, 20, 11])
  expect([...new Set(common.flatMap((p) => p.results))].sort()).toEqual([
    'FAIL',
    'NOT_APPLICABLE',
    'NOT_RUN',
    'PASS',
  ])
})
test('Python denominators and suppressed diagnostics', () => {
  expect(python).toHaveLength(21)
  expect(python.filter((p) => p.package.root_toml === 'True')).toHaveLength(11)
  expect(python.filter((p) => p.package.dependencies)).toHaveLength(19)
  expect(python.filter((p) => p.package.constraint)).toHaveLength(15)
  const mapped = python.filter((p) => p.command.target)
  expect(mapped).toHaveLength(15)
  expect(
    ['PASS', 'NO MATCHING PROBE', 'UNTESTABLE'].map(
      (s) => mapped.filter((p) => p.command.version === s).length,
    ),
  ).toEqual([11, 3, 1])
  expect(data.conventions).toHaveLength(8)
  expect(data.conventionDisplay.slice(5).map((r) => [r.yes, r.no, r.unknown])).toEqual([
    ['21', '0', '0'],
    ['15', '0', '6'],
    ['19', '2', '0'],
  ])
  expect(
    data.conventions.find((c) => c.indicator === 'Standard library logging import'),
  ).toMatchObject({ Detected: '10', 'No match': '11', Unknown: '0' })
  for (const p of python)
    expect(p.checks.map((r) => r.check)).toEqual(data.conventions.map((c) => c.indicator))
  expect(JSON.stringify(data)).not.toMatch(/traceback|deprecation warning/i)
})
