import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

function directoryEvidence() {
  const { release } = JSON.parse(readFileSync('src/censusSummary.json', 'utf8'))
  const data = JSON.parse(gunzipSync(readFileSync(`study-data/${release}.json.gz`)).toString())
  const aliases: Record<string, string[]> = {}
  const shared: Record<string, string> = {}
  const matched: string[] = []
  const downloads: Record<string, [number | null, number]> = {}
  const checked: string[] = []
  for (const name of Object.keys(data)) {
    const r = data[name]
    const months = r.downloads.filter((n: number | null) => n !== null)
    downloads[name] = [months.length ? months.reduce((a: number, b: number) => a + b, 0) : null, months.length]
    if (r.command || r.checksByPackage?.artifact) checked.push(name)
    if (r.inventory) aliases[name] = r.inventory.entries
    if (r.shared.length > 1) shared[name] = r.shared[0]
    if (r.controls?.length === 4 && r.controls.every((c: { matched: boolean }) => c.matched))
      matched.push(name)
  }
  return { aliases, shared, matched, downloads, checked }
}

function reports() {
  const assets = new Map<string, string>()
  for (const file of readdirSync('study-data').filter((f) => f.endsWith('.json.gz'))) {
    const release = file.slice(0, -8)
    const data = JSON.parse(gunzipSync(readFileSync(`study-data/${file}`)).toString())
    for (const id of Object.keys(data)) {
      if (!/^[a-z0-9._-]+$/.test(id) || data[id].package !== id || data[id].release !== release)
        throw new Error(`Report identity mismatch: ${id}`)
      assets.set(`releases/${release}/${id}.json`, JSON.stringify(data[id]))
    }
  }
  return assets
}

export default defineConfig({
  define: { __DIRECTORY_EVIDENCE__: JSON.stringify(directoryEvidence()) },
  plugins: [
    react(),
    {
      name: 'seebot-reports',
      configureServer(server) {
        const assets = reports()
        server.middlewares.use((req, res, next) => {
          const data = assets.get(req.url?.split('?')[0].slice(1) ?? '')
          if (!data) return next()
          res.setHeader('Content-Type', 'application/json')
          res.end(data)
        })
      },
      generateBundle() {
        for (const [fileName, source] of reports())
          this.emitFile({ type: 'asset', fileName, source })
      },
    },
  ],
  // Only approved live assets. Historical datasets and paper PDFs stay out of Pages.
  publicDir: 'site',
  build: {
    reportCompressedSize: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'report-metadata', test: /(reportMetadata|trends|study)\.json$/ }],
        },
      },
    },
  },
  base: process.env.GITHUB_ACTIONS ? '/seebot/' : '/',
})
