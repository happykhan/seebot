import { useEffect, useState } from 'react'
import { formatNumber } from './charts'
import { describeSeverity } from './presentation'
import { dataRoot, type Index } from './dataset'
import type { ProbeObservation, NativeRule } from './types'
import { describeRule, ruleDocumentationUrl } from './catalogue'
export function failureExplanation(probe: ProbeObservation, checkId: string): string {
  if (probe.status === 'PASS') return 'The observed behaviour met the expectation for this check.'
  if (probe.status !== 'FAIL')
    return String(probe.observed.reason ?? probe.notes ?? 'No completed result.')
  if (checkId === 'CLI-SEMANTICALLY-EMPTY-INPUT-001')
    return 'The check expected successful completion with a valid zero-record result.'
  const exit = probe.observed.exit_code
  const diagnostic = probe.observed.diagnostic_class
  const timedOut = probe.observed.timed_out
  if (timedOut === true) return 'The command did not finish within the assessment time limit.'
  if (probe.observed.crash_detected === true)
    return 'The output contained an internal exception, segmentation fault or other crash marker.'
  if (checkId === 'CLI-HELP-001') {
    if (exit !== 0)
      return 'Useful help text was displayed, but the documented help command returned a non-zero exit code.'
    return 'The command did not return recognizable usage or option guidance.'
  }
  if (checkId === 'CLI-VERSION-001') {
    if (exit !== 0) return 'The documented version command returned a non-zero exit code.'
    if (probe.observed.audited_version_present === false)
      return 'The command completed, but its output did not identify the audited package version.'
  }
  if (checkId === 'CLI-VALID-RUN-001')
    return exit === 0
      ? 'The command completed, but an expected output was missing, empty or structurally invalid.'
      : 'The miniature example returned a non-zero exit code.'
  if (checkId === 'CLI-STREAMS-001')
    return exit === 0
      ? 'The command completed, but its streamed output was empty or structurally invalid.'
      : 'The documented standard-input or standard-output mode returned a non-zero exit code.'
  if (exit === 0)
    return 'The command returned exit code 0, so the problematic input was accepted instead of reported as an error.'
  if (probe.observed.required_any_text_present === false)
    return 'The command failed, but its message did not identify the supplied input, option or value problem.'
  if (diagnostic == null || diagnostic === 'NONE' || diagnostic === 'EMPTY')
    return 'The command failed without a useful diagnostic.'
  return (
    probe.notes ?? 'The observed behaviour did not meet one or more expectations for this check.'
  )
}

export function RuleRows({ analyzer, rules }: { analyzer: string; rules: NativeRule[] }) {
  return (
    <>
      {rules.map((rule) => {
        const url = ruleDocumentationUrl(analyzer, rule.rule)
        const label = <code>{rule.rule}</code>
        return (
          <div className="finding-rule" key={rule.rule}>
            <div>
              <strong>{url ? <a href={url}>{label}</a> : label}</strong>
              <span>{describeRule(analyzer, rule.rule)}</span>
            </div>
            <b>{formatNumber(rule.count)}</b>
          </div>
        )
      })}
    </>
  )
}

export function AdvisoryTable({ rows }: { rows: Record<string, unknown>[] }) {
  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Advisory</th>
            <th>Ecosystem</th>
            <th>Dependency</th>
            <th>Installed</th>
            <th>Fixed in</th>
            <th>Source</th>
            <th>Impact characteristics</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const advisoryId = String(row.advisory_id)
            const fixed = Array.isArray(row.fixed_versions) ? row.fixed_versions.map(String) : []
            return (
              <tr key={`${advisoryId}-${row.dependency}-${row.source}`}>
                <td>
                  <a href={`https://osv.dev/vulnerability/${encodeURIComponent(advisoryId)}`}>
                    <code>{advisoryId}</code>
                  </a>
                </td>
                <td>{String(row.ecosystem)}</td>
                <td>{String(row.dependency)}</td>
                <td>{String(row.resolved_version)}</td>
                <td>{fixed.length ? fixed.join(', ') : 'Not listed'}</td>
                <td>{String(row.source ?? 'Runtime input')}</td>
                <td className="severity-description">
                  {Array.isArray(row.native_severity) && row.native_severity.length
                    ? row.native_severity.map((value) => {
                        const description = describeSeverity(String(value))
                        return (
                          <div key={String(value)}>
                            <span>{description.summary}</span>
                            {description.vector && (
                              <details>
                                <summary>Show CVSS vector</summary>
                                <code>{description.vector}</code>
                              </details>
                            )}
                          </div>
                        )
                      })
                    : 'Unspecified'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Methods({ dataset }: { dataset: Index }) {
  return (
    <section className="methods-page">
      <h1>Assessment methods</h1>
      <p className="methods-lead">
        Seebot examines repository metadata and source code, tests command-line behaviour and checks
        runtime dependencies for known advisories.
      </p>
      <p>
        <a href={`${dataRoot}dataset.json`} download>
          Download full dataset (JSON)
        </a>{' '}
        ·{' '}
        <a href="https://github.com/happykhan/seebot/blob/29e15ec/docs/protocol.md">
          Study protocol
        </a>
      </p>
      <div className="method-section">
        <h2>Software selection and review dates</h2>
        <p>
          The survey considered {dataset.methodology.candidate_survey_size} download-ranked Bioconda
          package names and identified {dataset.methodology.eligible_cli_projects_found} eligible
          command-line projects. The {dataset.projects.length} reviewed tools come from a pilot
          selected for language and interface diversity and three curated expansions. These findings
          describe the tested versions and cases. Downloads do not measure users. The snapshot date
          is {dataset.snapshot_date}. Source history uses annual July snapshots; missing
          observations do not establish when a project began.
        </p>
      </div>
      <div className="method-section">
        <h2>Correction · 22 December 2026</h2>
        <p>
          In the July 2026 release, 58 checks across 23 tools were incorrectly summarised as passing
          when the probe was not run. Failure rates use failed checks divided by completed checks
          (passed plus failed). Missing, untestable, unexecuted, inapplicable and audit-error
          outcomes are excluded. A tool can have both failures and incomplete coverage.
        </p>
      </div>
      <div className="method-section">
        <h2>Repository practices</h2>
        <p>
          Repository observations describe the information and maintenance signals available to
          users and contributors. Seebot records days since the latest non-bot commit and published
          release, non-bot commits and active months during the preceding year, and whether the
          repository is explicitly archived. It also records a README, installation instructions, a
          worked usage example, licence and citation guidance, conventional unit-test files or
          framework configuration, and continuous integration that performs verification. Seebot
          detects test patterns and workflow definitions. It does not run upstream test suites or
          verify that the configured workflows pass.
        </p>
      </div>
      <div className="method-section">
        <h2>Source-code analysis</h2>
        <p>
          Source is analysed separately for each implementation language. The production-source
          selection excludes test fixtures, documentation, examples, generated output and vendored
          code. Measurements include physical lines, the longest file, the proportion of files above
          500 lines, function-length and cyclomatic-complexity 90th percentiles, documented
          functions, repeated exact six-line blocks and language-specific static-analysis findings.
          Analyzer rules retain their native identifiers because their meaning and severity depend
          on the analyzer and language; the website provides a plain-language description alongside
          each identifier.
        </p>
      </div>
      <div className="method-section">
        <h2>Command-line tests</h2>
        <p>
          Curated commands exercise the installed interface with small shared biological fixtures or
          a software-specific fixture where necessary. The review asks for help and version
          information, performs a representative miniature run, and observes the use of standard
          output and standard error. Robustness probes supply no arguments, missing files, zero-byte
          files, malformed data, a valid file of the wrong biological format, unknown options,
          invalid values and unwritable output locations. A separate no-data probe supplies a valid
          format containing zero biological records and checks that successful output remains
          structurally valid with zero records. For each probe Seebot records the command, exit
          status, standard streams, timeout and any output created.
        </p>
      </div>
      <div className="method-section">
        <h2>Dependency scanning</h2>
        <p>
          Dependency assessment combines repository and installation evidence. Seebot records Python
          dependencies declared in <code>pyproject.toml</code>, separating runtime, optional, build
          and development requirements.{' '}
          <a href="https://google.github.io/osv-scanner/supported-languages-and-lockfiles/">
            OSV-Scanner’s ecosystem-specific parsers
          </a>{' '}
          inspect supported repository lockfiles and manifests. Seebot also inventories the exact
          disposable Pixi environment used for executable checks and sends installed PyPI, Maven and
          npm names and versions to OSV-Scanner. The full resolved Conda package inventory is
          retained even when a package cannot be mapped to an OSV ecosystem. Perl projects with a{' '}
          <code>cpanfile</code> or <code>cpanfile.snapshot</code> are checked with{' '}
          <a href="https://metacpan.org/pod/cpan-audit">CPAN Audit</a>. Documentation, test and
          benchmark dependencies remain separate from runtime results.
        </p>
      </div>
      <div className="method-section">
        <h2>Limitations</h2>
        <p>
          The command-line tests check behaviour and output structure for small examples. They do
          not establish scientific accuracy, performance on research datasets, ease of use or
          long-term maintainability.
        </p>
      </div>
    </section>
  )
}

const guidanceSections = [
  {
    area: 'handover',
    title: 'Maintenance and handover',
    introduction:
      'Tell users what support they can expect and give a new maintainer enough information to prepare a release.',
    evidence: 'Review maintenance statements and activity across 1,314 repositories.',
    href: '#/study?section=5',
    items: [
      'Date the maintenance statement, list supported releases and set a review date. Mark expired declarations as unconfirmed.',
      'Identify where to report bugs, ask for support and disclose security issues privately.',
      'Document a clean source build, the test command and the expected result.',
      'Explain how to publish a release, transfer access and find a co-maintainer.',
      'State whether AI-assisted contributions are accepted and what disclosure, testing and human review are required.',
    ],
  },
  {
    area: 'repository',
    title: 'Getting started',
    evidence: 'Review the handover resources found in 1,314 repositories.',
    href: '#/study?section=4',
    introduction:
      'Help users understand, cite, install and contribute to the software before they run it.',
    items: [
      'State the software’s purpose and intended users near the start of the README.',
      'Provide installation instructions that have been checked in a clean environment.',
      'Include at least one representative command with its expected input and output.',
      'State the software licence in a standard licence file.',
      'Provide a citation file, publication reference or explicit citation instructions.',
      'Keep unit tests in conventional locations and run them in continuous integration.',
      'Run a verification workflow for supported platforms and language versions.',
      'Publish named releases and maintain a concise record of user-visible changes.',
    ],
  },
  {
    area: 'usage',
    title: 'Command-line behaviour',
    evidence: '52 of 558 screened help outputs contained an example heading.',
    href: '#/usability?section=1',
    introduction:
      'Make normal operation predictable and errors useful to people and automated workflows.',
    items: [
      'Provide useful -h or --help output with required inputs and a representative example.',
      'Provide a version option that identifies the installed software release.',
      'Use standard output for results and standard error for progress and diagnostics.',
      'Return a non-zero exit code when the requested operation cannot be completed.',
      'Run a small valid example and check the structure of every expected output.',
      'Test missing paths, zero-byte input and syntactically malformed input.',
      'Test valid FASTA, FASTQ, SAM, VCF or other inputs containing zero records and verify that the resulting output is also valid and empty.',
      'Test a valid biological file of the wrong format and explain the incompatibility.',
      'Test unknown options, invalid parameter values and unwritable output locations.',
      'Identify required inputs, accepted formats, parameter types, defaults and allowed values in help.',
      'Return zero for a successful help request. Explain what to do without arguments unless the command reads from standard input.',
      'Name the invalid argument and give a concrete correction. Keep internal tracebacks out of routine error messages.',
      'Provide a named launcher for Java tools and keep internal helper commands off the user’s PATH.',
      'Avoid hard-coded installation paths and check external requirements before starting work.',
    ],
  },
  {
    area: 'dependencies',
    title: 'Installation and dependencies',
    evidence: 'Read how the command environments were isolated.',
    href: '#/methods?section=4',
    introduction:
      'Make runtime requirements visible and keep known vulnerable versions out of releases.',
    items: [
      'Declare direct runtime dependencies in a standard machine-readable manifest.',
      'Commit the ecosystem’s resolved lockfile when that is normal practice for an application.',
      'Keep development, documentation and test requirements separate from runtime requirements.',
      'Run the ecosystem-appropriate vulnerability check in continuous integration.',
      'Review each advisory in the context of the resolved version and reachable functionality.',
      'Update or replace affected dependencies and record any justified temporary exception.',
      'Remove dependencies that are no longer used by production code.',
      'Document external databases, reference data and network services required at runtime.',
      'Disclose installation and first-use downloads, expected sizes and writable cache locations.',
    ],
  },
  {
    area: 'python',
    title: 'Python packaging and diagnostics',
    introduction:
      'For Python projects, compare the installed command with the package declarations and the versions tested in CI.',
    evidence: 'Two of 295 interpretable unknown-option responses contained a Python traceback.',
    href: '#/usability?section=3',
    items: [
      'Declare the package version, build backend, supported Python versions and runtime dependencies.',
      'Verify the installed console entry point and compare its reported version with the distribution metadata.',
      'Separate optional user features from test, documentation and development dependencies.',
      'Run tests across supported Python versions and check that importing a module does not start the command.',
      'Check help, invalid options and missing arguments for tracebacks and deprecation warnings.',
      'Document the agreed line limit and run style, import and docstring checks in continuous integration.',
    ],
  },
]
const validItems = new Set(guidanceSections.flatMap((s) => s.items.map((_, i) => `${s.area}-${i}`)))

export function Guidance() {
  const [saved, setSaved] = useState(true)
  const [checked, setChecked] = useState<string[]>(() => {
    try {
      const list = JSON.parse(localStorage.getItem('seebot-guidance-checklist') ?? '[]')
      return Array.isArray(list)
        ? [...new Set<string>(list.filter((id) => validItems.has(id)))]
        : []
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('seebot-guidance-checklist', JSON.stringify(checked))
    } catch {
      setSaved(false)
    }
  }, [checked])
  const total = guidanceSections.reduce((sum, section) => sum + section.items.length, 0)
  const toggle = (id: string) =>
    setChecked((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    )
  return (
    <section className="methods-page guidance-page">
      <h1>Maintainer checklist</h1>
      <p>
        Use this checklist to review a release or prepare a handover. Items reflect the studies and
        published guidance. Progress tracks your review, without grading the software.
      </p>
      <p className="methods-lead">
        Tick each item as you verify it.{' '}
        {saved
          ? 'Progress is saved in this browser.'
          : 'Storage unavailable. Changes last only while this page stays open.'}
      </p>
      <div className="checklist-progress row">
        <strong>
          {checked.length} of {total} items reviewed
        </strong>
        <progress value={checked.length} max={total} />
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Clear all reviewed items?')) setChecked([])
          }}
          disabled={!checked.length}
        >
          Reset checklist
        </button>
      </div>
      <div className="guidance-checklist">
        {guidanceSections.map((section, sectionIndex) => {
          const complete = section.items.filter((_, itemIndex) =>
            checked.includes(`${section.area}-${itemIndex}`),
          ).length
          return (
            <article key={section.area}>
              <header>
                <span>0{sectionIndex + 1}</span>
                <div>
                  <h2>{section.title}</h2>
                  <p>{section.introduction}</p>
                </div>
                <strong>
                  {complete}/{section.items.length}
                </strong>
              </header>
              <p>
                {section.evidence} <a href={section.href}>View evidence</a>
              </p>
              {section.area === 'handover' && (
                <p>
                  <a
                    download
                    href={`${import.meta.env.BASE_URL}maintenance-example/MAINTENANCE.yml`}
                  >
                    Download MAINTENANCE.yml
                  </a>{' '}
                  ·{' '}
                  <a download href={`${import.meta.env.BASE_URL}maintenance-example/README.md`}>
                    Example README
                  </a>
                </p>
              )}
              <div>
                {section.items.map((item, itemIndex) => {
                  const id = `${section.area}-${itemIndex}`
                  return (
                    <label className={checked.includes(id) ? 'checked' : ''} key={id}>
                      <input
                        type="checkbox"
                        checked={checked.includes(id)}
                        onChange={() => toggle(id)}
                      />
                      <span aria-hidden="true">✓</span>
                      <em>{item}</em>
                    </label>
                  )
                })}
              </div>
            </article>
          )
        })}
      </div>
      <div className="guidance-note">
        <h2>Standards and scope</h2>
        <p>
          <a href="https://doi.org/10.1186/2047-217X-2-15">Seemann’s ten recommendations</a> ·{' '}
          <a href="https://clig.dev/">CLI Guidelines</a> ·{' '}
          <a href="https://www.gnu.org/prep/standards/">GNU Coding Standards</a> ·{' '}
          <a href="https://peps.python.org/pep-0008/">PEP 8</a> ·{' '}
          <a href="https://peps.python.org/pep-0257/">PEP 257</a>
        </p>
        <p>
          Review scientific validity, performance, scalability, accessibility, privacy, data
          governance, and interoperability separately.
        </p>
      </div>
    </section>
  )
}
