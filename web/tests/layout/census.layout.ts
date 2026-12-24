import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const entries: typeof import('../../src/censusIndex.json') = JSON.parse(
  readFileSync('src/censusIndex.json', 'utf8'),
)
const summary = JSON.parse(readFileSync('src/censusSummary.json', 'utf8'))

test('Repository files and directories link to the reviewed commit', async ({ page }) => {
  await page.goto('./#/software/acinetoscope')
  const root = 'https://github.com/bbeckley-hub/acinetoscope/blob/571a97124f6041a3dda883797168769a4e4b954c'
  for (const file of ['CITATION.cff', 'CONTRIBUTING.md', 'LICENSE']) {
    await expect(page.getByRole('link', { name: file, exact: true })).toHaveAttribute('href', `${root}/${file}`)
  }
  await expect(page.locator('.result-list').getByText('No match', {exact:true}).first()).toBeVisible()
  await page.goto('./#/software/10x_bamtofastq')
  await expect(page.getByRole('link', {name:'test', exact:true})).toHaveAttribute(
    'href', 'https://github.com/10XGenomics/bamtofastq/tree/5569e27deca4a9ec6e3aeeaa170814e6b0711541/test',
  )
})

test('Directory sorts recorded downloads across pages and preserves filters', async ({page,isMobile}) => {
  await page.goto('./#/software')
  const top = page.locator('.tool-row').first()
  await expect(top.locator('strong')).toHaveText('htslib')
  await expect(top.locator('.download-count')).toContainText('3,592,712')
  await page.goto('./#/software?sort=software&dir=asc&page=2')
  if (isMobile) await page.getByLabel('Sort by', {exact:true}).selectOption('downloads')
  else await page.getByRole('button', {name:'Sort by Downloads'}).click()
  await expect(top.locator('strong')).toHaveText('htslib')
  await expect(top.locator('.download-count')).toContainText('3,592,712')
  await expect(page).not.toHaveURL(/page=2/)
  await page.getByLabel('Cohort', {exact:true}).selectOption('eligible')
  await expect(top.locator('strong')).toHaveText('SAMtools',{ignoreCase:true})
  await expect(top.locator('.download-count')).toContainText('3,298,933')
  if (isMobile) await page.getByRole('button',{name:/Descending/}).click()
  else await page.getByRole('button',{name:'Sort by Downloads'}).click()
  await expect(page).toHaveURL(/dir=asc/)
  await expect(top.locator('.download-count')).not.toContainText('Unknown')
  await page.goto('./#/software?sort=downloads&dir=desc&page=53')
  await expect(top.locator('.download-count')).toContainText('Unknown')
})

test('Diagnostic selectors exclude inapplicable builds even after navigation', async ({ page }) => {
  const rows = page.locator('.tool-row')
  await page.goto('./#/software?metric=warning&result=Unassessed')
  await expect(page.locator('.current-directory')).toContainText('64 builds')
  for (const [key, n] of [
    ['warning', 64],
    ['exception', 67],
    ['bare', 350],
  ] as const) {
    await page.getByLabel('Observation', { exact: true }).selectOption(key)
    await page.getByLabel('Result', { exact: true }).selectOption('')
    await expect(rows).toHaveCount(50)
    await expect(page.locator('.current-directory')).toContainText('362 builds')
    await page.getByLabel('Language', { exact: true }).selectOption('python')
    await page.getByLabel('Result', { exact: true }).selectOption('Unassessed')
    await page.getByLabel('Language', { exact: true }).selectOption('')
    await expect(page.locator('.current-directory')).toContainText(`${n} builds`)
    await page.goBack()
    await expect(page.locator('.current-directory')).toContainText(`${n} builds`)
  }
})

test('Executable aliases and measured subsets lead to the right reports', async ({ page }) => {
  await page.goto('./#/software')
  for (const [alias, id] of [
    ['bamCompare', 'deeptools'],
    ['htseq-qa', 'htseq'],
    ['cmalign', 'infernal'],
  ]) {
    await page.getByRole('searchbox').fill(alias)
    await expect(page.locator('.tool-row')).toHaveCount(1)
    await expect(page.locator('.tool-row')).toHaveAttribute(
      'href',
      new RegExp('software/' + id + '\\?'),
    )
  }
  await page.goto('./#/software?coverage=matched')
  await expect(page.locator('.tool-row')).toHaveCount(17)
  await page.goto('./#/software?coverage=lint')
  await expect(page.locator('.current-directory')).toContainText('88 records')
  await page.goto('./#/software?marker=installation&result=Yes')
  await expect(page.locator('.current-directory')).toContainText('1,847 distinct repositories')
  for (const name of ['bactopia', 'tabix']) {
    await page.goto('./#/software/' + name)
    await expect(page.locator('a[href*="/blob/"][href*="#L"]').first()).toHaveAttribute(
      'href',
      /github\.com\/.*\/blob\/[a-f0-9]{40}\/.*#L\d+/,
    )
  }
})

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
