import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const entries: typeof import('../../src/censusIndex.json') = JSON.parse(
  readFileSync('src/censusIndex.json', 'utf8'),
)
const summary = JSON.parse(readFileSync('src/censusSummary.json', 'utf8'))

test('Catalogue navigation preserves the subset and pagination', async ({ page }) => {
  await page.goto('./#/software?cohort=candidates')
  await expect(page.locator('.current-directory')).toContainText('2,298 records')
  await page.getByRole('button', { name: 'Next', exact: true }).first().click()
  await expect(page).toHaveURL(/page=2/)
  const before = page.url()
  await page.locator('.tool-row').first().click()
  await page.getByText('Back to search').click()
  await expect(page).toHaveURL(before)
  await page.getByLabel('Coverage', { exact: true }).selectOption('unmapped')
  await expect(page.locator('.current-directory')).toContainText('176 records')
  await expect(page).not.toHaveURL(/page=2/)
  await page.goto('./#/software?marker=installation&result=Yes')
  const n = entries.filter(
    (x) => ['original', 'additional'].includes(x.cohort) && x.markers?.includes('installation'),
  ).length
  await expect(page.locator('.current-directory')).toContainText(
    `${n.toLocaleString('en-US')} records`,
  )
})

test('A missing or stale evidence asset cannot populate a report', async ({ page }) => {
  const id = '10x_bamtofastq'
  const asset = `**/releases/${summary.release}/${id}.json`
  await page.route(asset, (route) => route.fulfill({ status: 404 }))
  await page.goto(`./#/software/${id}`)
  await expect(page.getByRole('alert')).toContainText('Evidence unavailable')
  await page.unroute(asset)
  await page.route(asset, (route) => route.fulfill({ json: { package: id, release: 'stale' } }))
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Evidence unavailable')
  await page.unroute(asset)
  await page.getByText('Retry', { exact: true }).click()
  await expect(page.getByRole('heading', { name: id, exact: true })).toBeVisible()
  await expect(page.locator('.month-bars button')).toHaveCount(12)
})

test('Deep links remain usable at narrow widths with storage denied', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('denied')
      },
    }),
  )
  const longest = entries
    .filter((x) => x.cohort === 'original')
    .sort((a, b) => b.id.length - a.id.length)[0]
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ['software?cohort=candidates', `software/${longest.id}`, 'explore']) {
      await page.goto('./#/' + route)
      if (route.includes('/'))
        await expect(page.getByText('Download this report (JSON)')).toBeVisible()
      await expect(page.locator('main')).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(1)
    }
  }
})
