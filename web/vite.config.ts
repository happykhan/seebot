import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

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
