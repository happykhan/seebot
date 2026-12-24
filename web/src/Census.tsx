import { useEffect, useState } from 'react'
import summary from './censusSummary.json'
import { Table } from './Study'
import { Copy } from './common'

export const reportURL = (name: string) =>
  `${import.meta.env.BASE_URL}releases/${summary.release}/${encodeURIComponent(name)}.json`
export const terms: Record<string, string> = {
  installation: 'Installation',
  usage: 'Usage, example or shell block',
  citation: 'Citation',
  help: 'Help switch',
  version: 'Version switch',
  expected: 'Expected or example output',
  sourceSetup: 'Source setup',
  testCommand: 'Test command',
  docsLink: 'Documentation link',
  aiTerm: 'AI terminology',
}
const files: Record<string, string> = {
  licenseFile: 'Licence',
  citationFile: 'Citation',
  contributionFile: 'Contributing',
  securityFile: 'Security',
  changeFile: 'Change history',
  agentFile: 'Agent instructions',
  maintenanceFile: 'Maintenance',
  testsDirectory: 'Test directory',
  pythonManifest: 'Python project',
  rustManifest: 'Rust manifest',
  javaManifest: 'Java build',
  nativeBuild: 'Native build',
  perlManifest: 'Perl manifest',
}
const python: Record<string, string> = {
  buildSystem: 'Build system',
  groups: 'Dependency groups',
  optional: 'Optional dependencies key',
  projectTable: 'Project table',
  requiresPython: 'Python version declaration',
  ruff: 'Ruff configuration',
  runtime: 'Dependencies key',
  scripts: 'Script declarations',
}
const scenarios: Record<string, string> = {
  missing_input: 'Missing path',
  empty_input: 'Zero bytes',
  malformed_input: 'Punctuation',
  wrong_format: 'JSON object',
}
const rules: Record<string, string> = {
  D103: 'Missing function docstring',
  E501: 'Long line',
  F401: 'Unused import',
  F821: 'Undefined name',
  I001: 'Import order',
  N802: 'Function name',
}
const fmt = (n: number | string) => Number(n).toLocaleString('en-US')
function sourceLine(url: string, line: number | string) {
  if (url.startsWith('https://bitbucket.org/'))
    return url.replace('/raw/', '/src/') + '#lines-' + line
  return (
    url
      .replace(
        /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\//,
        'https://github.com/$1/blob/',
      )
      .replace('/-/raw/', '/-/blob/') +
    '#L' +
    line
  )
}

type Evidence = {
  package: string
  release: string
  summary: string
  version: string
  recipe: string
  screen: null | {
    eligibility: string
    reason: string
    mapping: string
    command: string
    commandLine: number | string | null
    scopeSource?: string
    purpose?: string
  }
  shared: string[]
  downloads: (number | null)[]
  months: string[]
  activity: {
    activity: string
    last_commit: string
    commit_link: string
    github_release: string
    archived: string | boolean | null
  }
  separateRepository: boolean
  history: null | { repository: string }
  engagement: null | {
    last_event: string
    event_date: string
    event_url: string
    truncated: string
    signal: string
    lifecycle: string
    branch_link: string
    branch_date: string
    evidence_url: string
    evidence_date: string
  }
  repository: null | {
    repository: string
    language: string
    revision: string
    files: null | Record<string, string | null>
    python: null | Record<string, boolean>
    documents: { readme: { url: string; status: string; lines?: Record<string, number> } }
  }
  command: null | { repository: string }
  build: null | { environmentPackages: number; pythonInventory: string[] }
  controls:
    | null
    | {
        scenario: string
        status: string
        reason: string
        exit: number | null
        stderrText: boolean | null
        traceback: boolean | null
      }[]
  lint: null | { files: number; revision: string; counts: Record<string, number> | null }
}
export function Signal({ value }: { value: boolean | null }) {
  return (
    <span className={'signal ' + (value === null ? 'unknown' : value ? 'met' : 'review')}>
      {value === null ? 'Unassessed' : value ? 'Match' : 'No match'}
    </span>
  )
}

export function CensusIntro() {
  const all = summary.activity.find((x) => x.cohort === 'expanded' && x.band === 'All')!
  return (
    <div className="panel census-intro">
      <h2>Bioconda catalogue · 22 December 2026</h2>
      <p>
        We screened 13,184 package names for a genomic purpose and a command-line interface. Of{' '}
        <a href="#/software?cohort=candidates">{fmt(summary.packages)} candidates</a>,{' '}
        {fmt(summary.eligibility.eligible)} were included in the genomic command-line set.{' '}
        <a href="#/software?cohort=unresolved">{fmt(summary.eligibility.unresolved)} were not included</a>
        .
      </p>
      <p>
        {fmt(all.mapped)} names linked to <strong>{fmt(summary.repositories)} repositories</strong>.
        These candidates recorded {fmt(all.recorded)} downloads from November 2025 to October 2026.
        Only {fmt(all.complete)} names had data for all twelve months. Automated installations count
        towards downloads.
      </p>
      <a href="#/explore">Explore activity and documentation</a> ·{' '}
      <a href="#/methods">Evidence and limitations</a>
    </div>
  )
}

export function CensusTables() {
  const groups = summary.activity.filter((x) => x.cohort === 'expanded' && x.band !== 'All')
  return (
    <div className="census-details">
      <h2>Recorded downloads by last observed commit</h2>
      <p>
        Expanded candidates · November 2025 to October 2026. Commit intervals end on 22 December
        2026. The median excludes packages without recorded months. A long interval cannot establish
        that support has ended.
      </p>
      <Table
        label="Candidate activity"
        columns={['Interval', 'Repositories', 'Packages', 'Downloads', 'Median', 'Full year']}
        rows={groups.map((x) => [
          x.band,
          fmt(x.repositories),
          <a href={'#/software?band=' + encodeURIComponent(x.band)}>{fmt(x.packages)}</a>,
          fmt(x.recorded),
          fmt(x.median),
          fmt(x.complete),
        ])}
      />
      <h2>Text markers in repository documentation</h2>
      <p>
        Each repository counts once. Select a count to see linked packages, including names that
        share a repository. A missing phrase can reflect different wording. A match alone cannot
        establish that instructions work.
      </p>
      <Table
        label="README coverage"
        columns={['README marker', 'Match', 'No match', 'Unassessed', 'Assessed']}
        rows={summary.documents
          .filter((x) => terms[x.item])
          .map((x) => [
            terms[x.item],
            ...['Yes', 'No', 'Unassessed'].map((value, i) => (
              <a key={value} href={`#/software?marker=${x.item}&result=${value}`}>
                {fmt([x.yes, x.no, x.unresolved][i])}
              </a>
            )),
            fmt(x.assessed),
          ])}
      />
      <h2>File names at the repository root</h2>
      <Table
        label="Root inventory"
        columns={['File or directory', 'Match', 'Assessed', 'Unassessed']}
        rows={summary.documents
          .filter((x) => files[x.item])
          .map((x) => [files[x.item], fmt(x.yes), fmt(x.assessed), fmt(x.unresolved)])}
      />
    </div>
  )
}

export function ExtraChecks() {
  return (
    <div className="census-details">
      <h2>Exit status varied with the input supplied</h2>
      <a href="#/software?coverage=matched">Inspect the matched commands</a>
      <p>
        We supplied four inert inputs to the same commands with a single file argument. Each row
        counts commands with interpretable results in all four scenarios. A nonzero exit alone does
        not show why the command stopped.
      </p>
      <Table
        label="Matched negative controls"
        columns={['Input', 'Commands', 'Nonzero exit', 'Standard error text', 'Traceback']}
        rows={summary.controls
          .filter((x) => x.subset === 'matched')
          .map((x) => [scenarios[x.case], x.assessed, x.nonzero, x.stderrText, x.traceback])}
      />
      <h2>Python source findings under common settings</h2>
      <a href="#/software?coverage=lint">Inspect the source assessments</a>
      <p>
        Ruff 0.15.21 screened {summary.lint.reduce((n, x) => n + x.files, 0)} selected files. Counts
        depend on source scope and configuration. Each row covers one rule. We excluded tests,
        templates and known third-party code.
      </p>
      <Table
        label="Python lint"
        columns={['Rule', 'No findings', 'Assessed', 'Total findings']}
        rows={Object.entries(rules).map(([k, title]) => {
          const completed = summary.lint.filter((x) => x.status === 'OBSERVED' && x.files > 0)
          const counts = completed.map((x) => x.counts[k as keyof typeof x.counts])
          return [
            `${k} · ${title}`,
            counts.filter((n) => n === 0).length,
            counts.length,
            fmt(counts.reduce((a, b) => a + b, 0)),
          ]
        })}
      />
    </div>
  )
}

function Downloads({ r }: { r: Evidence }) {
  const [month, set] = useState(0)
  const peak = Math.max(1, ...r.downloads.map((x) => x ?? 0))
  const amount = (i: number) => (r.downloads[i] === null ? 'Unknown' : fmt(r.downloads[i]!))
  return (
    <>
      <h2>Monthly downloads</h2>
      <p aria-live="polite">
        {r.months[month]} · {amount(month)} downloads
      </p>
      <div className="month-bars">
        {r.months.map((m, i) => (
          <button
            key={m}
            aria-label={`${m}: ${amount(i)}`}
            aria-pressed={month === i}
            onClick={() => set(i)}
            onFocus={() => set(i)}
          >
            <span style={{ height: `${(100 * (r.downloads[i] ?? 0)) / peak}%` }} />
            {r.downloads[i] === null ? '?' : ''}
          </button>
        ))}
      </div>
      <div className="row">
        <small>Nov 2025</small>
        <small>Oct 2026</small>
      </div>
      <details>
        <summary>Exact monthly counts</summary>
        <Table
          label="Monthly downloads"
          columns={['Month', 'Recorded downloads']}
          rows={r.months.map((m, i) => [m, amount(i)])}
        />
      </details>
      <p>
        Missing months are unknown. Downloads include automated installations and repeat requests.
      </p>
    </>
  )
}

function Details({ r, full }: { r: Evidence; full: boolean }) {
  const repo = r.repository,
    doc = repo?.documents.readme,
    s = r.screen
  const raw = repo?.repository
  return (
    <div className="census-details">
      {full && (
        <>
          <h1>{r.package}</h1>
          <p>{r.summary}</p>
        </>
      )}
      <p>
        Channel version {r.version} · {r.recipe && <a href={r.recipe}>Bioconda recipe</a>} · 22
        December 2026
      </p>
      {s ? (
        <p>
          <strong>
            {s.eligibility === 'eligible'
              ? 'Included'
              : s.eligibility === 'supplement'
                ? 'Supplementary match'
                : 'Not included'}
            .
          </strong>{' '}
          {s.reason}.
          {s.command && (
            <>
              {' '}
              Command reviewed: <code>{s.command}</code>.
              {s.commandLine && doc?.url && (
                <>
                  {' '}
                  <a href={sourceLine(doc.url, s.commandLine)}>README line {s.commandLine}</a>.
                </>
              )}
              {s.scopeSource && (
                <>
                  {' '}
                  Scope term in {s.scopeSource}: {s.purpose}. Eligibility awaits review.
                </>
              )}
            </>
          )}
        </p>
      ) : (
        <p>This pilot record is outside the expanded candidate screen.</p>
      )}
      {s && !repo && (
        <p>Repository unassessed: {s.mapping}. No repository observations were transferred.</p>
      )}
      <SoftwareChecks data={(r as Evidence & {checksByPackage?: Observation}).checksByPackage} />
      {full && <Downloads r={r} />}
      {repo && (
        <>
          <h2>Repository evidence</h2>
          {r.separateRepository && (
            <p>
              The channel and tested build have separate repository links. Activity below concerns
              the channel mapping. The monthly history and source screen refer to the tested build’s
              repository.
            </p>
          )}
          <p>
            <a href={raw}>{raw}</a> · {repo.language ?? 'Language unknown'}
          </p>
          {r.shared.length > 1 && (
            <p>
              Shared repository:{' '}
              {r.shared.map((name) => (
                <a key={name} href={`#/software/${name}`}>
                  {name}{' '}
                </a>
              ))}
            </p>
          )}
          <p>
            Archive status:{' '}
            {String(r.activity.archived).toLowerCase() === 'true'
              ? 'archived'
              : String(r.activity.archived).toLowerCase() === 'false'
                ? 'not archived'
                : 'unknown'}
            . Default-branch commit interval: {r.activity.activity}.{' '}
            {r.activity.last_commit && (
              <a href={r.activity.commit_link}>
                Last observed non-bot commit · {r.activity.last_commit.slice(0, 10)}
              </a>
            )}
            {r.activity.github_release && (
              <> · Release observed {r.activity.github_release.slice(0, 10)}</>
            )}
          </p>
          {r.engagement?.event_url && (
            <p>
              Additional evidence:{' '}
              <a href={r.engagement.event_url}>
                {r.engagement.last_event} · {r.engagement.event_date.slice(0, 10)}
              </a>
              .
            </p>
          )}
          {r.engagement && (
            <p>
              Two-year review: {r.engagement.signal}.
              {r.engagement.truncated === 'True' && ' Retrieval limits applied.'}
              {r.engagement.branch_link && (
                <>
                  {' '}
                  <a href={r.engagement.branch_link}>
                    Branch record · {r.engagement.branch_date.slice(0, 10)}
                  </a>
                  .
                </>
              )}{' '}
              Provisional notice screen: {r.engagement.lifecycle}.
              {r.engagement.evidence_date && (
                <> Notice dated {r.engagement.evidence_date.slice(0, 10)}.</>
              )}
              {r.engagement.evidence_url && (
                <>
                  {' '}
                  <a href={r.engagement.evidence_url}>Review source</a>
                </>
              )}
            </p>
          )}
          <p>Commit history alone cannot establish whether support continues.</p>
          <h2>README markers</h2>
          {doc?.lines ? (
            <>
              <p>
                <a href={doc.url}>Pinned document</a>. Review unmatched terms in context. The screen
                can miss alternative wording.
              </p>
              <dl className="result-list">
                {Object.entries(doc.lines).map(([k, n]) => (
                  <div key={k}>
                    <dt>{terms[k]}</dt>
                    <dd>
                      <Signal value={!!n} />{' '}
                      {n > 0 && <a href={sourceLine(doc.url, n)}>Line {n}</a>}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p>
              Unassessed · {doc?.status.toLowerCase().replaceAll('_', ' ')}. Other documentation may
              exist.
            </p>
          )}
          <h2>Repository files and packaging</h2>
          {repo.files ? (
            <dl className="result-list">
              {Object.entries(repo.files).map(([k, v]) => (
                <div key={k}>
                  <dt>{files[k]}</dt>
                  <dd>
                    {v ? (
                      <a
                        href={`${repo.repository}/${k === 'testsDirectory' ? 'tree' : 'blob'}/${repo.revision}/${encodeURIComponent(v)}`}
                      >
                        {v}
                      </a>
                    ) : (
                      <Signal value={false} />
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>Root inventory unavailable.</p>
          )}
          {repo.python && (
            <>
              <h3>Root pyproject.toml declarations</h3>
              <p>
                A key can have an empty value. These checks do not establish an installed dependency
                or interpreter compatibility.
              </p>
              <dl className="result-list">
                {Object.entries(repo.python).map(([k, v]) => (
                  <div key={k}>
                    <dt>{python[k]}</dt>
                    <dd>
                      <Signal value={v} />
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </>
      )}
      {r.build && (
        <p>
          The tested environment contained {r.build.environmentPackages} packages.
          {r.build.pythonInventory.length > 0 &&
            ` Installed Python: ${r.build.pythonInventory.join(', ')}.`}
        </p>
      )}
      {r.controls && (
        <>
          <h2>Inert input checks</h2>
          <Table
            label="Input checks"
            columns={['Input', 'Exit', 'Observation']}
            rows={r.controls.map((x) => [
              scenarios[x.scenario],
              x.exit ?? 'Unassessed',
              x.status === 'OBSERVED'
                ? `${x.stderrText ? 'Text on standard error' : 'No standard error text'}${x.traceback ? ' · Traceback' : ''}`
                : x.reason.replaceAll('_', ' '),
            ])}
          />
          <p>
            These probes record behaviour with non-biological inputs. A zero exit can be valid for
            an empty file.
          </p>
        </>
      )}
      {r.lint?.counts && (
        <>
          <h2>Python source screen</h2>
          <p>
            Ruff 0.15.21 · {r.lint.files} files · revision{' '}
            <a href={`${r.history?.repository}/tree/${r.lint.revision}`}>
              <code>{r.lint.revision.slice(0, 12)}</code>
            </a>
          </p>
          <Table
            label="Ruff findings"
            columns={['Rule', 'Findings']}
            rows={Object.entries(r.lint.counts).map(([k, n]) => [`${k} · ${rules[k]}`, fmt(n)])}
          />
        </>
      )}
      {full && (
        <>
          <h2>Assessment coverage</h2>
          <p>
            Outside the installed-command and stewardship samples. Command behaviour, input
            handling, interpreter compatibility, source lint, issue histories and handover were
            unassessed. Repository files cannot establish those results.
          </p>
          <a download href={reportURL(r.package)}>
            Download this report (JSON)
          </a>
        </>
      )}
    </div>
  )
}

export function EvidencePanel({
  id,
  full = false,
  suffix = '',
}: {
  id: string
  full?: boolean
  suffix?: string
}) {
  const [record, set] = useState<Evidence>()
  const [failed, fail] = useState(false)
  const [retry, attempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fail(false)
    fetch(reportURL(id), { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw Error()
        return res.json()
      })
      .then((data) => {
        if (data.package !== id || data.release !== summary.release) throw Error()
        if (!controller.signal.aborted) set(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [id, retry])
  const body = failed ? (
    <p role="alert">
      Evidence unavailable for this release.{' '}
      <button onClick={() => attempt(retry + 1)}>Retry</button>
    </p>
  ) : record?.package === id ? (
    <Details r={record} full={full} />
  ) : (
    <p role="status">Loading evidence…</p>
  )
  return full ? (
    <article className="panel study report">
      <div className="row">
        <a href={'#/software' + suffix}>Back to search</a>
        <Copy />
      </div>
      {body}
    </article>
  ) : (
    body
  )
}
import { SoftwareChecks, type Observation } from './SoftwareChecks'
