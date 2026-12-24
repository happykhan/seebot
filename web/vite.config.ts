import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'

const commandExport = execFileSync('python3', ['-I', '-B', 'command_records.py'], {
  encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
})
type EvidenceBuild = {
  package: string; artifact: string; version: string; build: string; command: string;
  language: string; installation: string; tableBuild: string; checks: Record<string,string>;
  calls: Record<string,Record<string,string>>; attempts: Record<string,string>[]
}
const { builds, sources, controls }: {
  builds: EvidenceBuild[]; sources: Record<string, Record<string,string>>; controls: Record<string,string>[]
} = JSON.parse(commandExport)
const commandIndex = builds.map(b => ({
  id: b.package, artifact: b.artifact, version: b.version, build: b.build, command: b.command,
  language: b.language, installation: b.installation, tableBuild: b.tableBuild === 'True',
  checks: b.installation === 'PROBED' ? b.checks : {}, calls: b.calls,
  attempts: b.attempts.map((a: Record<string, string>) => [a.check, a.status, a.exit, a.stdoutBytes, a.stderrBytes]),
}))

function directoryEvidence() {
  const { release } = JSON.parse(readFileSync('src/censusSummary.json', 'utf8'))
  const data = JSON.parse(gunzipSync(readFileSync(`study-data/${release}.json.gz`)).toString())
  const aliases: Record<string, string[]> = {}
  const shared: Record<string, string> = {}
  const downloads: Record<string, [number | null, number]> = {}
  const checked: string[] = []
  for (const name of Object.keys(data)) {
    const r = data[name]
    const months = r.downloads.filter((n: number | null) => n !== null)
    downloads[name] = [months.length ? months.reduce((a: number, b: number) => a + b, 0) : null, months.length]
    if (r.command || r.checksByPackage?.artifact) checked.push(name)
    if (r.inventory) aliases[name] = r.inventory.entries
    if (r.shared.length > 1) shared[name] = r.shared[0]
  }
  return { aliases, shared, downloads, checked }
}

function reports() {
  const assets = new Map<string, string>()
  assets.set('scale/commands.json', commandExport)
  const maintenance = JSON.parse(readFileSync('src/maintenanceRecords.json', 'utf8'))
  const selected = JSON.parse(readFileSync('src/censusSummary.json', 'utf8')).release
  const groups = new Map<string, EvidenceBuild[]>()
  for (const b of builds) groups.set(b.package, [...(groups.get(b.package) ?? []), b])
  for (const file of readdirSync('study-data').filter((f) => f.endsWith('.json.gz'))) {
    const release = file.slice(0, -8)
    const data = JSON.parse(gunzipSync(readFileSync(`study-data/${file}`)).toString())
    for (const id of Object.keys(data)) {
      if (!/^[a-z0-9._-]+$/.test(id) || data[id].package !== id || data[id].release !== release)
        throw new Error(`Report identity mismatch: ${id}`)
      assets.set(`releases/${release}/${id}.json`, JSON.stringify(data[id]))
      if (release === selected && groups.has(id)) {
        const study = { builds: groups.get(id), maintenance: maintenance[id] ?? null,
          sourceChecks: sources[id] ?? null, matchedControls: controls.filter(c => c.package === id) }
        assets.set(`scale/reports/${id}.json`, JSON.stringify({catalogue: data[id], study}))
      }
    }
  }
  return assets
}

export default defineConfig({
  define: {
    __DIRECTORY_EVIDENCE__: JSON.stringify(directoryEvidence()),
    __COMMAND_INDEX__: JSON.stringify({builds: commandIndex, sources}),
  },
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
