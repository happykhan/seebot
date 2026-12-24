import { test, expect, type Page } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'

const shots = process.env.SEEBOT_SHOTS
async function check(p: Page, name: string) {
  await p.evaluate(async () => {
    await document.fonts.ready
    window.scrollTo(0, 0)
  })
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1)
  await expect(p.locator('body')).not.toContainText(/July|2026-07-01|provisional pilot/i)
  if (shots) {
    mkdirSync(shots, { recursive: true })
    await p.screenshot({ path: `${shots}/${name}-${p.viewportSize()?.width}.png`, fullPage: true })
  }
}
test('Page labels keep existing links and identify the active page', async ({ page: p }) => {
  await p.goto('./#/')
  const nav = p.getByRole('navigation', { name: 'Main' })
  for (const [slug, label] of [
    ['study', 'Maintenance'], ['usability', 'Usability'], ['explore', 'Command checks'],
    ['software', 'Directory'], ['methods', 'Methods'], ['guidance', 'Checklist'], ['', 'Overview'],
  ]) {
    const link = nav.getByRole('link', { name: label, exact: true })
    await expect(link).toHaveAttribute('href', `#/${slug}`)
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'page')
    await expect(p).toHaveTitle(`Seebot · ${label}`)
    if (slug === 'explore') await expect(p.locator('main h1')).toHaveText('Command behaviour and help text')
  }
})
test('December release and download', async ({ page: p }) => {
  for (const retired of ['data/dataset.json', 'data/views', 'figures-6-12.pdf'])
    expect(existsSync('dist/' + retired)).toBe(false)
  await p.goto('./#/')
  await expect(p.locator('main h2').first()).toHaveText('Activity after repository creation')
  await expect(p.locator('main')).not.toContainText('13,184')
  await expect(p.locator('main')).toContainText('447 of 714 repositories')
  await expect(p.locator('main')).toContainText('134 repositories')
  await expect(p.locator('.current-home .intro')).toContainText('1,319 genomic software packages')
  const index = p.getByRole('navigation', { name: 'Explore Seebot' })
  const destinations = p.getByRole('navigation', { name: 'Main' }).locator('a:not([aria-current])')
  await expect(index.getByRole('link')).toHaveCount(6)
  for (const link of await destinations.all()) {
    await expect(index.getByRole('link', {name: await link.innerText(), exact: true}))
      .toHaveAttribute('href', (await link.getAttribute('href'))!)
  }
  await expect(p.locator('.activity-columns strong')).toHaveText(
    ['68,574', '44,298', '28,373', '21,991', '17,250'],
  )
  await check(p, 'overview')
  const download = p.waitForEvent('download')
  await p.getByText('Download command checks (JSON)').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('seebot-december-2026.json')
  const { builds } = JSON.parse((await (await file.createReadStream()).toArray()).join(''))
  expect(builds).toHaveLength(1334)
  expect(builds.filter((b: {installation:string}) => b.installation === 'PROBED')).toHaveLength(675)
  await p.getByLabel('Use dark mode').click()
  await check(p, 'overview-dark')
})
test('Catalogue selection and download coverage live together in Methods', async ({page}) => {
  await page.goto('./#/methods?section=2')
  const section = page.locator('.method-section').filter({hasText:'Catalogue screening'})
  await expect(section).toContainText('13,184')
  await expect(section).toContainText('35,110,959')
  await expect(section.getByRole('link', {name:'1,319 included'})).toHaveAttribute('href','#/software?cohort=eligible')
})
test('Help figures, drilldown, and project record', async ({ page: p }) => {
  await p.goto('./#/')
  await p.getByText(/Usability and Python study/).click()
  await expect(p.locator('main')).toContainText('675 builds of 666 included packages')
  await expect(p.locator('img[src*="scale/Figure-"]')).toHaveCount(7)
  await p.getByText('Exit codes for 17 commands').click()
  await expect(p.locator('#panel-9').locator('..').locator('tbody tr')).toHaveCount(17)
  await expect(p.locator('.current-plot a')).toHaveCount(21)
  await expect(p.locator('main')).not.toContainText(/70 pilot|6 \/ 68|255 interpretable/)
  await expect(p.getByText('52 / 558', { exact: true })).toHaveCount(1)
  await check(p, 'usability')
  await p.getByRole('link', { name: /Example heading 52/ }).click()
  await expect(p.locator('.current-directory')).toContainText('558 builds')
  await p.getByLabel('Result', { exact: true }).selectOption('Yes')
  await expect(p.locator('.current-directory')).toContainText('52 builds')
  await p.getByRole('link', { name: /freebayes/i }).click()
  await expect(p.getByRole('heading', { name: 'FreeBayes', exact: true })).toBeVisible()
  await check(p, 'record')
  await p.getByText('Back to search').click()
  await expect(p.locator('.current-directory')).toContainText('52 builds')
  await p.getByLabel('Result', { exact: true }).selectOption('Unassessed')
  await expect(p.locator('.current-directory')).toContainText('117 builds')
})
test('Stewardship figures and records', async ({ page: p }) => {
  await p.goto('./#/')
  await p.getByText(/Maintenance and handover study/).click()
  await expect(p.locator('.study section')).toHaveCount(6)
  await expect(p.locator('.study img[src*="scale/Figure-"], .study .stacks')).toHaveCount(5)
  await expect(p.locator('.study')).toContainText('76 repositories')
  await expect(p.locator('.study a[href="./scale/longitudinal-coverage.csv"]')).toHaveCount(1)
  await expect(p.locator('.study a[href="./scale/links.csv"]')).toHaveCount(1)
  await expect(p.locator('.study')).toContainText('with download data')
  await expect(p.locator('.study a[href="./scale/activity-coverage.csv"]')).toHaveCount(1)
  await expect(p.locator('.study a[href="./scale/handover.csv"]')).toHaveCount(1)
  await expect(p.locator('.study')).toContainText('410 repositories flagged for review')
  await expect(p.locator('.sample-detail')).toHaveCount(0)
  await expect(p.locator('.study')).not.toContainText(/Selected sample|60 projects|650 issues/)
  await expect(p.locator('.resources .stack-row')).toHaveCount(5)
  await expect(p.locator('.replies .stack-row')).toHaveCount(5)
  await expect(p.locator('.replies .stack-row').last()).toContainText('No closure 43.4%')
  await expect(p.locator('.replies .stack').last()).toHaveAttribute('aria-label', /Reply and closure: 3438/)
  await expect(p.locator('.resources .stack').last()).toHaveAttribute('aria-label', /Unknown: 174/)
  await check(p, 'study')
  await p.goto('./#/software?cohort=study')
  await expect(p.locator('.current-directory')).toContainText(/1,?316/)
  await p.goto('./#/study?tool=tadtool')
  await expect(p.locator('.record')).toContainText('tadtool stewardship')
  await expect(p.locator('.record')).toContainText('2016-06')
  await p.goto('./#/software/fastp')
  await p.getByText('Stewardship record').click()
  await expect(p.getByRole('heading', { name: 'fastp stewardship' })).toBeVisible()
  await p.getByText('Back to project records').click()
  await expect(p.locator('#study-6')).toBeInViewport()
  await p.getByLabel('Use dark mode').click()
  await check(p, 'study-dark')
})
test('Individual reports combine only eligible evidence', async ({ page: p }) => {
  await p.goto('./#/software')
  await expect(p.locator('.current-directory')).toContainText('700 with command checks')
  await expect(p.locator('.tool-row')).toHaveCount(50)
  await p.getByRole('searchbox').fill('bactopia')
  await expect(
    p.locator('.tool-row strong').filter({ hasText: /^bactopia-variants$/ }),
  ).toHaveCount(1)
  await p
    .locator('.tool-row strong')
    .filter({ hasText: /^bactopia$/ })
    .click()
  await expect(p.locator('.report')).toContainText('Repository evidence')
  await expect(p.locator('.report')).not.toContainText('Tested version')
  await p.goto('./#/software/cutadapt')
  await expect(p.locator('.report section')).toHaveCount(10)
  await expect(p.locator('.report')).toContainText('Python diagnostics')
  await expect(p.locator('table[aria-label="Seemann recommendations"] tbody tr')).toHaveCount(10)
  await p.getByText(/Declared dependencies/).click()
  await check(p, 'cutadapt')
  const dl = p.waitForEvent('download')
  await p.getByText('Download this report (JSON)').click()
  const file = await dl
  expect(file.suggestedFilename()).toBe('seebot-cutadapt-2026-12.json')
  const report = JSON.parse((await (await file.createReadStream()).toArray()).join(''))
  expect(report.study.builds[0].package).toBe('cutadapt')
  expect(report.study.maintenance.repository).toContain('cutadapt')
  await p.goto('./#/software/samtools')
  await expect(p.locator('.report')).toContainText('Line 20')
  const monthly = p.getByRole('figure', { name: 'Monthly activity and downloads' })
  await expect(monthly).toContainText('3,298,933 total')
  await expect(p.getByRole('figure', { name: 'Cumulative issue outcomes' })).toBeVisible()
  await monthly.locator('.history-axis button').first().click()
  await expect(monthly.locator('figcaption')).toContainText('301,847')
  await p.getByText('Build and evidence identifiers').click()
  await check(p, 'samtools')
  await p.goto('./#/software/fastp')
  await expect(p.locator('.report')).toContainText('Latest observed event')
  await expect(p.locator('.history-plot')).toHaveCount(2)
  await expect(p.locator('.history-plot').last()).toContainText('8 of 25 by day 365')
  await check(p, 'fastp')
  const trends = p.locator('.tool-trends')
  await p.mouse.move(0, 0)
  expect(
    await trends
      .locator('.history-scale span')
      .evaluateAll((nodes) =>
        nodes.every(
          (node) =>
            node.clientHeight <= Math.ceil(parseFloat(getComputedStyle(node).lineHeight)) &&
            node.scrollWidth <= node.clientWidth,
        ),
      ),
  ).toBe(true)
  if (shots) await trends.screenshot({ path: `${shots}/plots-${p.viewportSize()?.width}.png` })
  await p.getByRole('button', { name: 'After publication' }).click()
  await expect(trends).toContainText('Five years from 2018-09')
  await expect(trends.locator('.history-plot').first().locator('.history-axis button')).toHaveCount(
    5,
  )
  await trends.locator('summary').first().click()
  await expect(trends.locator('tbody tr').first()).toContainText('Year 1')
})
test('Check indicators distinguish a failed expectation from a text screen and missing evidence', async ({
  page: p,
}) => {
  await p.goto('./#/software')
  await p.getByLabel('Cohort', { exact: true }).selectOption('command')
  const rows = p.locator('.tool-row .quick-checks')
  await expect(p.locator('.current-directory')).toContainText('675 builds · 666 packages')
  await expect(rows).toHaveCount(50)
  await expect(rows.locator('.signal')).toHaveCount(150)
  await expect(p.locator('.tool-row:not(.with-checks) .signal')).toHaveCount(0)
  await p.getByRole('searchbox').fill('fastp')
  await expect(p.locator('.tool-row strong').filter({hasText:/^fastp$/})).toHaveCount(2)
  await p.locator('.tool-row strong').filter({hasText:/^fastp$/}).first().click()
  await expect(p.locator('.command-record h3')).toHaveCount(2)
  await p.goto('./#/software?query=rsem')
  await p.locator('.tool-row').first().click()
  const strip = p.locator('.report-checks .quick-checks')
  await expect(strip.locator('.signal')).toHaveText(['Unmet', 'No match', 'Met'])
  await check(p, 'indicators')
  await p.getByRole('button', { name: 'View command evidence' }).click()
  await expect(p.getByRole('heading', { name: 'Command-line usability' })).toBeInViewport()
  await p.getByLabel('Use dark mode').click()
  await check(p, 'indicators-dark')
  await p.goto('./#/software/searchgui')
  await expect(strip.locator('.unknown')).toHaveCount(3)
})
test('Search and evidence for incomplete checks', async ({ page: p }) => {
  await p.goto('./#/')
  await p.getByRole('searchbox').fill('SearchGUI')
  await p.getByRole('button', { name: 'Search' }).click()
  await expect(p.locator('.tool-row')).toHaveCount(1)
  await p.locator('.tool-row').click()
  await expect(p.getByText('Read-only installation')).toHaveCount(3)
  await p.goto('./#/software/unknown')
  await expect(p.getByText('Unknown tool.', { exact: false })).toBeVisible()
})
test('Python comparisons keep exclusions distinct', async ({ page: p }) => {
  await p.goto('./#/explore')
  await p.getByRole('button', { name: 'Python' }).click()
  await p.reload()
  await expect(p.getByText(/362 tested builds of 359 included packages/)).toBeVisible()
  await expect(p.locator('main')).toContainText('294 / 298')
  await expect(p.locator('main')).toContainText('293 / 295')
  await expect(p.locator('main')).toContainText('11 / 12')
  await check(p, 'explore')
  await p.getByRole('link', { name: /No traceback without arguments/ }).click()
  await p.getByLabel('Result', { exact: true }).selectOption('No')
  await expect(p.locator('.tool-row')).toHaveCount(1)
  await expect(p.locator('.current-directory')).toContainText('samsift')
})
test('Checklist keeps relevant progress, links and reset confirmation', async ({ page: p }) => {
  await p.goto('./#/guidance')
  const first = p.getByRole('checkbox').first()
  await first.check()
  await p.reload()
  await expect(first).toBeChecked()
  await check(p, 'guidance')
  await p.getByText('Reset checklist').click()
  await expect(first).toBeChecked()
  p.once('dialog', (d) => d.accept())
  await p.getByText('Reset checklist').click()
  await expect(first).not.toBeChecked()
  const download = p.waitForEvent('download')
  await p.getByText('Download MAINTENANCE.yml').click()
  expect((await download).suggestedFilename()).toBe('MAINTENANCE.yml')
  await p.getByRole('link', { name: 'View evidence' }).last().click()
  await expect(p.locator('#commands-3')).toBeInViewport()
})
test('Storage denied and unknown routes', async ({ page: p }) => {
  await p.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw Error('blocked')
      },
    }),
  )
  await p.goto('./#/about')
  await expect(p.getByText(/Storage unavailable/)).toBeVisible()
  await p.goto('./#/unknown')
  await expect(p.getByText('Open overview')).toBeVisible()
})
test('All pages reflow and remain current', async ({ page: p, isMobile }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  for (const w of isMobile ? [320] : [768, 1101]) {
    await p.setViewportSize({ width: w, height: 850 })
    for (const route of [
      'overview',
      'study',
      'usability',
      'explore',
      'software',
      'software/samtools',
      'guidance',
      'methods',
    ]) {
      await p.goto('./#/' + route)
      await p.locator('main h1').waitFor()
      await check(p, route.replace('/', '-'))
    }
  }
})
test('Keyboard navigation and zoom', async ({ page: p }) => {
  await p.goto('./#/')
  await p.locator('.current-home').waitFor()
  await p.keyboard.press('Tab')
  expect(await p.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe(
    'solid',
  )
  await p.setViewportSize({ width: 1440, height: 1000 })
  await p.evaluate(() => (document.documentElement.style.zoom = '200%'))
  await check(p, 'zoom')
})
