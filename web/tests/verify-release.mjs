import { chromium } from 'playwright'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'

const live = process.argv.includes('--live')
const base = live ? 'https://happykhan.github.io/seebot/' : 'http://127.0.0.1:4292/seebot/'
const release = JSON.parse(readFileSync('src/censusSummary.json')).release
const reports = JSON.parse(gunzipSync(readFileSync(`study-data/${release}.json.gz`)))
const dest = process.env.SEEBOT_SHOTS
assert(dest)
mkdirSync(dest, { recursive: true })
const browser = await chromium.launch()
const errors = []
const seen = []
const sha = (data) => createHash('sha256').update(data).digest('hex')
try {
  const context = await browser.newContext({ locale: 'en-GB', timezoneId: 'UTC' })
  context.on('page', (p) => p.on('pageerror', (err) => errors.push(err.message)))
  const page = await context.newPage()
  const result = await page.goto(base, { waitUntil: 'networkidle' })
  assert.equal(result.status(), 200)
  assert.equal(sha(await result.body()), sha(readFileSync('dist/index.html')))
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
    for (const [name, path] of [
      ['overview', ''],
      ['directory', 'software?cohort=candidates'],
      ['report', 'software/fastp'],
      ['catalogue', 'software/10x_bamtofastq'],
      ['study', 'study'],
      ['usability', 'usability'],
      ['methods', 'methods'],
    ]) {
      await page.goto(base + '#/' + path)
      await page.locator('main h1').first().waitFor()
      if (path.startsWith('software/'))
        await page.getByText('Download this report (JSON)').waitFor()
      await page.evaluate(async () => {
        await document.fonts.ready
        window.scrollTo(0, 0)
      })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        `${width}: ${path}`,
      )
      await page.screenshot({ path: `${dest}/${name}-${width}.png` })
    }
  }
  if (!process.argv.includes('--samples')) {
    const queue = Object.keys(reports).sort()
    const worker = async () => {
      const p = await context.newPage()
      await p.goto(base + '#/software')
      await p.locator('.tool-row').first().waitFor()
      while (queue.length) {
        const name = queue.shift()
        const response = p.waitForResponse(
          (r) => r.url() === `${base}releases/${release}/${name}.json`,
        )
        await p.evaluate((id) => {
          location.hash = `#/software/${id}`
        }, name)
        const res = await response
        assert.equal(res.status(), 200, name)
        assert.deepEqual(await res.json(), reports[name], name)
        await p.waitForFunction(
          (id) =>
            document.title === `Seebot · ${id}` &&
            document.querySelector('main .census-details') &&
            !!document.querySelector('main a[download]') &&
            !document.querySelector('main [role=alert]'),
          name,
          { polling: 20 },
        )
        seen.push(name)
      }
      await p.close()
    }
    await Promise.all(Array.from({ length: 3 }, worker))
    assert.equal(new Set(seen).size, Object.keys(reports).length)
  }
  assert.deepEqual(errors, [])
  writeFileSync(
    `${dest}/browser.json`,
    JSON.stringify({ base, release, seen: seen.sort(), errors, at: new Date().toISOString() }),
  )
  console.log(base, release, 'reports checked:', seen.length, 'screenshots: 14; page errors: 0')
} finally {
  await browser.close()
}
