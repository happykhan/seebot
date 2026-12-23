import { expect, test } from 'vitest'
import records from './verifiedCommands.json'
import study from './study.json'
import metadata from './reportMetadata.json'
import trends from './trends.json'

test('Tool plots preserve package download totals and all sampled issue outcomes', () => {
  expect(Object.keys(trends.projects).sort()).toEqual(Object.keys(metadata).sort())
  expect(trends.months).toHaveLength(12)
  expect(trends.months[0]).toBe('2025-11')
  expect(trends.months[11]).toBe('2026-10')
  const all = Object.values(trends.projects)
  for (const [id, p] of Object.entries(trends.projects)) {
    for (const values of [p.commits, p.replies, p.downloads]) {
      if (!values) continue
      expect(values).toHaveLength(12)
      expect(values.every((n) => n === null || (Number.isInteger(n) && n >= 0))).toBe(true)
    }
    const project = study.projects.find((s) => s.name === id)
    if (project) {
      expect(p.downloads.reduce<number>((a, n) => a + (n ?? 0), 0)).toBe(project.downloads)
      expect(p.issues?.at(-1) ?? null).toEqual(project.issues)
    }
  }
  expect(all.filter((p) => p.issues)).toHaveLength(50)
  expect(all.filter((p) => p.downloads.some((n) => n === null))).toHaveLength(4)
  expect(new Set(all.map((p) => p.repoId)).size).toBe(128)
  expect(all.filter((p) => p.commits)).toHaveLength(128)
  expect(all.filter((p) => p.replies)).toHaveLength(127)
  expect(trends.projects.dxpy.replies).toBeNull()
  expect(trends.projects.dxpy.issuesEnabled).toBe(false)
  study.bars.forEach(({ day, counts }, i) => {
    expect(trends.days[i]).toBe(day)
    expect(counts.map((_, j) => all.reduce((a, p) => a + (p.issues?.[i][j] ?? 0), 0))).toEqual(
      counts,
    )
  })
})

test('Every December package has a report and matched identities agree', () => {
  const ids = new Set([...records.map((r) => r.project), ...study.projects.map((p) => p.name)])
  expect(ids.size).toBe(128)
  expect(Object.keys(metadata).sort()).toEqual([...ids].sort())
  for (const r of records) {
    const s = study.projects.find((p) => p.name === r.project)
    if (s) expect(s.repository.toLowerCase()).toBe(r.repository.toLowerCase())
    expect(metadata[r.project as keyof typeof metadata]).toHaveProperty('dependencies')
  }
  for (const entry of Object.values(metadata)) {
    expect(entry.description).toBeTruthy()
    expect(entry.version).toBeTruthy()
    if ('readme' in entry) {
      expect(entry.readme.commit).toMatch(/\/commit\/[0-9a-f]{40}$/)
      expect(entry.readme.sha256).toMatch(/^[0-9a-f]{64}$/)
    }
  }
})

test('December site publishes only current observations and identifiers', () => {
  expect(new Set(records.map((r) => r.project)).size).toBe(70)
  expect(records).toHaveLength(70)
  expect(records.filter((r) => r.language === 'python')).toHaveLength(21)
  expect(
    records.filter((r) =>
      study.projects.some((s) => s.repository.toLowerCase() === r.repository.toLowerCase()),
    ),
  ).toHaveLength(2)
  expect(JSON.stringify(records)).not.toMatch(/july|2026-07-01|\/well\/|\/Users\//i)
  for (const r of records) {
    for (const p of r.probes) {
      expect(p.started_at).toMatch(/^2026-12-23T/)
      for (const hash of [p.stdout_sha256, p.stderr_sha256, r.artifact, r.lock, r.binary])
        expect(hash).toMatch(/^[0-9a-f]{64}$/)
      if (p.status !== 'OBSERVED') {
        expect(p.traceback).toBeNull()
        expect(p.deprecation).toBeNull()
        expect(p.help_keyword).toBeNull()
      }
    }
  }
})
test('Eligibility and direction agree with the December narrative', () => {
  const probes = records.flatMap<(typeof records)[number]['probes'][number]>((r) => r.probes)
  expect(probes).toHaveLength(264)
  const observed = probes.filter((p) => p.status === 'OBSERVED')
  expect(observed).toHaveLength(255)
  expect(probes.filter((p) => p.status === 'UNTESTABLE')).toHaveLength(3)
  expect(probes.filter((p) => p.status === 'ERROR')).toHaveLength(6)
  expect(observed.filter((p) => p.probe === 'help' && p.exit === 0)).toHaveLength(60)
  expect(observed.filter((p) => p.probe === 'invalid' && p.exit === 0)).toHaveLength(5)
  expect(records.filter((r) => r.markers.example_heading !== null)).toHaveLength(68)
  expect(records.filter((r) => r.markers.example_heading)).toHaveLength(6)
  expect(records.filter((r) => r.markers.usage_heading)).toHaveLength(57)
  expect(observed.filter((p) => p.probe === 'noargs' && p.traceback)).toHaveLength(2)
})
