import { Table } from './Study'

type Status = string
export type Build = {
  id: string
  artifact: string
  version: string
  build: string
  command: string
  language: string
  installation: string
  tableBuild: boolean
  checks: Record<string, Status>
  calls: Record<string, Record<string, Status>>
  attempts: [string, string, string, string, string][]
}
declare const __COMMAND_INDEX__: {
  builds: Build[]
  sources: Record<string, Record<string, Status>>
}
const { builds, sources } = __COMMAND_INDEX__
export const tested = builds.filter(b => b.installation === 'PROBED')
const byName = new Map<string, Build[]>()
for (const b of builds) {
  const group = byName.get(b.id) ?? []
  group.push(b)
  byName.set(b.id, group)
}
export const buildsFor = (id: string) => byName.get(id) ?? []
export const assessed = (s?: Status) => s === 'YES' || s === 'NO'
export const hasLint = (id: string) => assessed(sources[id]?.E501)
export const matchedControls = (id: string) => buildsFor(id).some(b => assessed(b.checks.missing_input))
export const behaviour = {
  longHelp: 'Help text with --help',
  shortHelp: 'Help text with -h',
  exit: 'Help exited zero',
  stdout: 'Help on stdout only',
  version: 'Version text with --version',
  invalid: 'Unknown option: nonzero exit',
  stderr: 'Unknown option: stderr only',
  noargs: 'Output with no arguments',
}
export const wording = {
  usage_heading: 'Usage or synopsis heading',
  options_heading: 'Options or parameters heading',
  example_heading: 'Example heading',
  default_marker: 'Mention of defaults',
  url: 'Web address',
  citation_marker: 'Citation keyword',
  input_marker: 'Input keyword',
  output_marker: 'Output keyword',
  quiet_switch: '--quiet in help',
  verbose_switch: '--verbose in help',
}
export const python = {
  warning: 'No deprecation warning in help',
  exception: 'No traceback with an unknown option',
  bare: 'No traceback without arguments',
}
export const metrics: Record<string, string> = {
  ...behaviour, ...wording, ...python, text: 'Help keyword with either standard switch',
}
const keys: Record<string, string> = { noargs: 'bare', bare: 'bareTrace', text: 'help' }
export const perCall = (id: string) => id === 'exit' || id === 'stdout'
export const pythonOnly = (id: string) => Object.hasOwn(python, id)
export const switches: Record<string, string> = { longHelp: '--help', shortHelp: '-h' }
export function results(b: Build, id: string) {
  if (pythonOnly(id) && b.language !== 'Python') return []
  if (perCall(id)) return Object.entries(b.calls).map(([slot, call]) => ({slot, status: call[id]}))
  return [{slot: '', status: b.checks[keys[id] ?? id] ?? 'NOT_RUN'}]
}
export const statusText = (s: string) => ({
  YES: 'Yes', NO: 'No', ERROR: 'Measurement error', UNKNOWN: 'Unknown', UNTESTABLE: 'Untestable',
  NOT_RUN: 'Not run', UNAVAILABLE: 'Unavailable', NOT_APPLICABLE: 'Inapplicable',
  UNMATCHED: 'Unmatched', OBSERVED: 'Observed',
} as Record<string,string>)[s] ?? s.replaceAll('_', ' ').toLowerCase()

export function CommandPlot({ rows, title, py = false }: {
  rows: Record<string,string>; title: string; py?: boolean
}) {
  const group = py ? tested.filter(b => b.language === 'Python') : tested
  return (
    <figure className="current-plot" aria-label={title}>
      {Object.entries(rows).map(([id, label]) => {
        const values = group.flatMap(b => results(b, id)).filter(x => assessed(x.status))
        const n = values.filter(x => x.status === 'YES').length
        const total = values.length
        return (
          <a key={id} href={`#/software?metric=${id}&result=Assessed${py || pythonOnly(id) ? '&language=python' : ''}`}>
            <span>{label}</span>
            <i aria-hidden="true">{total > 0 && <b style={{width:`${100*n/total}%`}} />}</i>
            <strong>{total ? `${n} / ${total}` : 'Not assessed'}</strong>
          </a>
        )
      })}
    </figure>
  )
}

export function CommandSections({py = false}: {py?: boolean}) {
  return <>
    <section>
      <h2 id="commands-2" tabIndex={-1}>Command behaviour and exit status</h2>
      <p>Each row shows matches among interpretable responses. Select a row to inspect the builds.
        Help exits and output streams count each switch separately. Other rows count builds.</p>
      <CommandPlot title="Command outcomes" rows={behaviour} py={py}/>
      <p className="caption">Only {py ? '12 Python-leading builds' : '38 builds'} had a dedicated no-argument check.
        Output can be an error message. We did not test invalid numeric values or unwritable destinations.</p>
    </section>
    <section>
      <h2 id="commands-1" tabIndex={-1}>Information in terminal help</h2>
      <p>We screened each build’s original help response for English headings, keywords and switches.
        This required a help keyword and readable text. Examples without a heading can be missed.</p>
      <CommandPlot title="Help text markers" rows={wording} py={py}/>
    </section>
    <section>
      <h2 id="commands-3" tabIndex={-1}>Python runtime diagnostics</h2>
      <p>Of 362 tested builds from Python-leading repositories, 298 had interpretable original help
        responses, 295 had unknown-option responses and 12 had no-argument responses.</p>
      <CommandPlot title="Python checks" rows={python} py/>
      <p className="caption">These checks look for literal warning and traceback text. Warning filters
        can suppress messages. Timeouts and measurement errors are excluded.</p>
    </section>
  </>
}

const checkNames: Record<string,string> = {
  ...switches, invalid: 'Unknown option', version: '--version', bare: 'No arguments',
  other_help: 'Other help', other_version: 'Other version', missing_input: 'Missing file',
  empty_input: 'Zero-byte file',
}
export function CommandRecord({id}: {id: string}) {
  const group = buildsFor(id)
  if (!group.length) return null
  return <div className="command-record">
    <h2>Command checks</h2>
    {group.map(b => <div key={b.artifact}>
      <h3>{b.command} · {b.version} <code>{b.build}</code></h3>
      <p>{b.tableBuild ? 'Table S1 build' : 'Additional build'} · {b.language} repository · SHA-256 <code>{b.artifact}</code></p>
      {b.installation !== 'PROBED' ? <p>Command checks not run: {statusText(b.installation)}.</p> : <>
        <Table label={`Recorded checks for ${b.version}`} columns={['Check','Status','Exit','stdout bytes','stderr bytes']}
          rows={b.attempts.map(([check,status,exit,out,err]) => [checkNames[check] ?? check, statusText(status), exit || '—', out || '—', err || '—'])}/>
        <details>
          <summary>Command results and help text markers</summary>
          <dl className="result-list">
            {Object.entries(metrics).flatMap(([key,label]) => results(b,key).map(({slot,status}) =>
              <div key={key+slot}><dt>{label} {switches[slot]}</dt><dd>{statusText(status)}</dd></div>
            ))}
          </dl>
        </details>
      </>}
    </div>)}
    {sources[id] && <details>
      <summary>Python source checks at the selected revision</summary>
      <p>Each result indicates whether the screen found no violations for that rule.</p>
      <dl className="result-list">{Object.entries(sources[id]).map(([rule, status]) =>
        <div key={rule}><dt>{rule}</dt><dd>{statusText(status)}</dd></div>)}</dl>
    </details>}
  </div>
}
