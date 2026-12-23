import { expect, test } from 'vitest'
import { projects, bars } from './study.json'

test('frozen pilot preserves cohorts, exclusions and distinct handover states', () => {
  expect(new Set(projects.map((p) => p.repository)).size).toBe(60)
  expect(projects.reduce((s, p) => s + p.downloads, 0)).toBe(3316891)
  const included = projects.filter((p) => p.years)
  expect(included.length).toBe(37)
  expect([0, 1, 2, 3, 4].map((y) => included.reduce((s, p) => s + p.years![y].commits, 0))).toEqual(
    [2177, 1690, 1088, 667, 509],
  )
  expect(projects.filter((p) => p.statement === 'No statement found')).toHaveLength(54)
  const setup = projects.filter((p) => p.handover.build === 0)
  expect(
    [0, 1, 2, 3].map((i) => setup.filter((p) => p.handover.test_command === i).length),
  ).toEqual([6, 26, 6, 2])
  expect(projects.filter((p) => p.issues)).toHaveLength(50)
  expect(bars.map((b) => b.counts.reduce((a, n) => a + n, 0))).toEqual(Array(5).fill(650))
  expect(bars.at(-1)?.counts).toEqual([294, 110, 181, 65])
})
