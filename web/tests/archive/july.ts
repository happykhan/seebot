// Archived browser scenarios for the retired July site, outside the active suite.
import { test, expect, type Page, type Locator } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const shots = process.env.SEEBOT_SHOTS
async function capture(p: Page, name: string) {
  if (!shots) return
  mkdirSync(shots, { recursive: true })
  await p.evaluate(async () => {
    await document.fonts.ready
    window.scrollTo(0, 0)
  })
  await p.screenshot({ path: `${shots}/${name}-${p.viewportSize()?.width}.png`, fullPage: true })
}
async function activate(target: Locator, mobile: boolean) {
  if (mobile) await target.tap()
  else {
    await target.focus()
    await target.press('Enter')
  }
}
async function fits(p: Page) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1)
}
test('July usability study, mapped commands and records', async ({ page: p, isMobile }) => {
  await p.goto('./#/')
  await activate(p.getByRole('link', { name: /Usability and Python study/ }), isMobile)
  await expect(p.locator('.u-matrix i')).toHaveCount(180)
  await expect(p.locator('.u-report section h2 span').filter({ hasText: 'Figure' })).toHaveText(
    [6, 7, 8, 9, 10, 11, 12].map((n) => `Figure ${n}.`),
  )
  await expect(p.locator('.u-dots tr')).toHaveCount(18)
  await expect(p.locator('.u-seemann tbody tr')).toHaveCount(10)
  await expect(p.locator('.u-inventory dd')).toHaveText(['1', '2', '0', '0', '5', '4', '9'])
  await expect(p.locator('.u-states tbody tr')).toHaveCount(8)
  await expect(p.getByRole('row', { name: /No lines flagged over 100 characters/ })).toContainText(
    '1 / 15',
  )
  await fits(p)
  await capture(p, 'usability')
  await activate(p.getByRole('link', { name: 'December rerun' }), isMobile)
  await expect(p.locator('#usability-12')).toBeFocused()
  await expect(p.getByRole('table', { name: 'Help text markers' })).toContainText('6 / 68')
  if (shots) {
    await p.locator('section:has(#usability-12)').screenshot({
      path: `${shots}/refresh-${p.viewportSize()?.width}.png`,
    })
  }
  await activate(p.getByRole('link', { name: 'Console scripts' }), isMobile)
  await expect(p.locator('#usability-5')).toBeFocused()
  await expect(p.getByRole('table', { name: 'Mapped command results' })).toContainText('11 / 11')
  await activate(p.getByRole('link', { name: 'Cutadapt', exact: true }), isMobile)
  await expect(p.getByRole('heading', { name: 'Cutadapt usability' })).toBeVisible()
  await expect(p.locator('article')).toContainText('cutadapt.cli:main_cli')
  await fits(p)
  await capture(p, 'usability-record')
  await activate(p.getByText('Full software report'), isMobile)
  await activate(p.getByText(/Usability record/), isMobile)
  await activate(p.getByText('Back to July project records'), isMobile)
  await expect(p.locator('#usability-7')).toBeInViewport()
  await p.getByLabel('Use dark mode').click()
  await p.setViewportSize({ width: isMobile ? 320 : 768, height: 850 })
  await fits(p)
  await capture(p, 'usability-dark')
})
test('study figures, project records and July links', async ({ page: p, isMobile }) => {
  await p.goto('./#/')
  await activate(p.getByRole('link', { name: /Maintenance and handover study/ }), isMobile)
  await expect(p.locator('.study section')).toHaveCount(6)
  await expect(p.locator('.scatter .point')).toHaveCount(60)
  expect(
    await p
      .locator('.scatter .horizontal span, .scatter .vertical span')
      .evaluateAll((ticks) =>
        ticks.every((t) => t.clientHeight <= parseFloat(getComputedStyle(t).lineHeight) + 1),
      ),
  ).toBe(true)
  await expect(p.locator('.resources .stack-row')).toHaveCount(14)
  await expect(p.locator('.replies .stack-row').last()).toContainText('62.2%')
  await expect(p.locator('.year-five')).toContainText('18 (49%)')
  await expect(p.locator('.study section').first()).toContainText('2,177')
  await fits(p)
  await capture(p, 'study')
  await activate(p.getByRole('link', { name: 'README statements' }), isMobile)
  await expect(p.locator('#study-5')).toBeInViewport()
  const download = p.waitForEvent('download')
  await p.getByText('Download MAINTENANCE.yml').click()
  expect((await download).suggestedFilename()).toBe('MAINTENANCE.yml')
  await p.goto('./#/software/fastp')
  await activate(p.getByText(/Stewardship record/), isMobile)
  await expect(p.getByRole('heading', { name: 'fastp stewardship' })).toBeVisible()
  await fits(p)
  await activate(p.getByText('Back to project records'), isMobile)
  await expect(p.locator('#study-6')).toBeInViewport()
  await p.getByLabel('Use dark mode').click()
  await p.setViewportSize({ width: isMobile ? 320 : 768, height: 850 })
  expect(
    await p.locator('.top nav a').evaluateAll((links) =>
      links.every((link) => {
        const range = document.createRange()
        range.selectNodeContents(link)
        return range.getClientRects().length === 1
      }),
    ),
  ).toBe(true)
  await fits(p)
  await capture(p, 'study-dark')
  await p.goto('./#/software/samtools')
  await p.locator('.report').waitFor()
  await expect(p.getByText(/Stewardship record/)).toHaveCount(0)
})
test('cold overview → 35 failures → evidence → restored list', async ({ page: p, isMobile }) => {
  const data: string[] = []
  p.on('request', (r) => {
    if (r.url().includes('/data/')) data.push(r.url().split('/').pop()!)
  })
  await p.goto('./#/')
  await expect(p.getByText('11/46 · 24%')).toBeInViewport()
  expect([...new Set(data)].sort()).toEqual(['index.json', 'manifest.json'])
  await fits(p)
  await capture(p, 'overview')
  await activate(p.getByRole('link', { name: 'Wrong biological format: 35 Failed' }), isMobile)
  await expect(p.getByText('35 tools')).toBeVisible()
  const item = p.locator('#entry-samtools')
  await item.scrollIntoViewIfNeeded()
  const top = await p.evaluate(() => scrollY)
  await activate(item, isMobile)
  const check = p.getByRole('button', { name: /Wrong biological format/ })
  await expect(check).toHaveAttribute('aria-expanded', 'true')
  await expect(p.getByText('View recorded evidence')).toBeVisible()
  await fits(p)
  if (!isMobile) {
    await p.evaluate(() => window.scrollTo(0, 0))
    const rail = p.locator('.rail')
    expect((await rail.boundingBox())!.y).toBeCloseTo((await p.locator('.report').boundingBox())!.y)
    await expect(rail.locator('[aria-current]')).toBeInViewport({ ratio: 1 })
  }
  await capture(p, 'report')
  const link = p.url()
  await activate(p.getByText('Back to search', { exact: false }), isMobile)
  await expect(item).toBeFocused()
  expect(Math.abs((await p.evaluate(() => scrollY)) - top)).toBeLessThan(5)
  await p.goto(link)
  await p.reload()
  await expect(check).toHaveAttribute('aria-expanded', 'true')
  await p.getByLabel('Use dark mode').click()
  await capture(p, 'dark')
  await p.getByRole('button', { name: 'Source', exact: true }).click()
  await expect(p.getByText(/No source snapshot/)).toBeVisible()
})
test('primary and component filters and search survive back', async ({ page: p, isMobile }) => {
  await p.goto('./#/explore?tab=Source')
  await activate(p.getByText('python · 21'), isMobile)
  await expect(p.getByText('21 tools')).toBeVisible()
  await p.goto('./#/software?language=python')
  await expect(p.getByText('27 tools')).toBeVisible()
  await p.getByRole('searchbox').fill('Pyrodigal')
  await activate(p.locator('#entry-pyrodigal'), isMobile)
  await expect(p.getByRole('heading', { name: 'Pyrodigal' })).toBeVisible()
  await p.goBack()
  await expect(p.getByRole('searchbox')).toHaveValue('Pyrodigal')
  await expect(p.locator('.directory .list a')).toHaveCount(1)
  await p.getByRole('searchbox').fill('no existing tool')
  await expect(p.getByText('Show all tools')).toBeVisible()
})
test('failed report, storage denied, unknown route', async ({ page: p }) => {
  await p.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw Error('blocked')
      },
    }),
  )
  await p.route('**/samtools.json', (r) => r.fulfill({ status: 503 }), { times: 1 })
  await p.goto('./#/projects/samtools')
  await p.getByRole('button', { name: 'Retry' }).click()
  await expect(p.getByRole('heading', { name: 'SAMtools' })).toBeVisible()
  await p.goto('./#/about')
  await expect(p.getByText(/Storage unavailable/)).toBeVisible()
  await p.getByRole('checkbox').first().check()
  await p.getByText('Reset checklist').click()
  await expect(p.getByRole('checkbox').first()).toBeChecked()
  await p.goto('./#/unknown')
  await expect(p.getByText('Open overview')).toBeVisible()
})
test('checklist persists and reset requires approval', async ({ page: p }) => {
  await p.goto('./#/guidance')
  const first = p.getByRole('checkbox').first()
  await first.check()
  await p.reload()
  await expect(first).toBeChecked()
  p.once('dialog', (d) => d.accept())
  await p.getByText('Reset checklist').click()
  await expect(first).not.toBeChecked()
})
test('sections reflow with reduced motion', async ({ page: p, isMobile }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto('./#/explore')
  await expect(p.getByText('37 tools →')).toBeVisible()
  await capture(p, 'explore')
  for (const width of isMobile ? [390, 320] : [1440, 768, 720]) {
    await p.setViewportSize({ width, height: 900 })
    for (const [route, selector] of [
      ['', 'main .usage'],
      ['explore', '.practice'],
      ['software', '.directory'],
      ['software/samtools', '.report'],
      ['methods', '.method-section'],
      ['guidance', 'progress'],
      ['explore?tab=History', '.measures table'],
      ['explore?tab=Findings', 'table'],
      ['software/abyss?tab=Source', 'dl'],
      ['software/samtools?tab=Dependencies', '.report details'],
    ]) {
      await p.goto('./#/' + route)
      await p.locator(selector).first().waitFor()
      await fits(p)
    }
  }
})

test('history, analyzer and missing data selections reproduce on reload', async ({ page: p }) => {
  await p.goto('./#/explore?tab=History&language=python&metric=production_lines')
  await expect(p.locator('tbody tr')).toHaveCount(6)
  await expect(p.getByText('Matched median')).toBeVisible()
  await p.goto('./#/explore?tab=Source&language=python&metric=lint_findings_per_kloc')
  await p.getByRole('combobox', { name: 'Analyzer' }).selectOption('ruff')
  await p.reload()
  await expect(p.locator('.observations tbody tr')).toHaveCount(23)
  await expect(p.locator('.observations tbody')).not.toContainText('pylint')
  await p.goto('./#/explore?tab=Usage')
  await p.getByRole('link', { name: 'Version reporting: 11 Missing' }).click()
  await expect(p.locator('.directory .list a')).toHaveCount(11)
  await p.goto('./#/software/genometools-genometools?check=CLI-SEMANTICALLY-EMPTY-INPUT-001')
  await expect(p.locator('button[aria-expanded=true]')).toContainText('Not run')
  await expect(p.locator('.evidence')).toContainText('requires review')
})

test('200% zoom, focus and accessible status contrast', async ({ page: p }) => {
  await p.goto('./#/')
  await p.locator('.usage').waitFor()
  await p.keyboard.press('Tab')
  expect(await p.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe(
    'solid',
  )
  for (const theme of ['light', 'dark']) {
    const ratio = await p.evaluate(() => {
      const luminance = (css: string) => {
        const [r, g, b] = css
          .match(/\d+/g)!
          .slice(0, 3)
          .map((v) => Number(v) / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const bg = luminance(getComputedStyle(document.querySelector('.usage')!).backgroundColor)
      return Math.min(
        ...Array.from(document.querySelectorAll('.usage a,.usage small,.usage strong'), (el) => {
          const fg = luminance(getComputedStyle(el).color)
          return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
        }),
      )
    })
    expect(ratio, theme).toBeGreaterThanOrEqual(4.5)
    if (theme === 'light') await p.getByLabel('Use dark mode').click()
  }
  await p.setViewportSize({ width: 1440, height: 1000 })
  await p.evaluate(() => (document.documentElement.style.zoom = '200%'))
  await fits(p)
  await p.goto('./#/software/samtools')
  await p.locator('.report').waitFor()
  await fits(p)
})
