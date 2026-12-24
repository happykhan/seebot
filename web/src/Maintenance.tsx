import data from './maintenance.json'
import './figures.css'

export const overview = data.overview

function EvidenceBars({ panel }: { panel: typeof data.panels[number] }) {
  const issues = panel.id === 3
  const labels = issues
    ? ['Neither', 'Reply only', 'Reply and closure', 'Closure only']
    : panel.head.slice(1)
  return (
    <figure className={`stacks ${issues ? 'replies' : 'resources'}`} aria-label={panel.title}>
      <div className="stack-key">
        {labels.map((label, i) => <span key={label}><i className={`part${i}`} />{label}</span>)}
      </div>
      {panel.rows.map(([label, ...values]) => {
        const counts = values.map(Number)
        const total = counts.reduce((a, b) => a + b, 0)
        const percent = (n: number) => `${(100 * n / total).toFixed(1)}%`
        return (
          <div key={label} className="stack-row">
            <span>{label === 'Tests' ? 'Test source' : label}</span>
            <div className="stack" role="img" aria-label={labels.map((l,i) => `${l}: ${counts[i]}`).join(', ')}>
              {labels.map((key, i) => counts[i] > 0 && (
                <span key={key} className={`part${i}${counts[i] / total < .16 ? ' narrow' : ''}`} style={{width: `${100 * counts[i] / total}%`}}>
                  {issues ? percent(counts[i]) : counts[i] / total >= .065 ? counts[i].toLocaleString('en-GB') : ''}
                </span>
              ))}
            </div>
            {issues && <b>No closure {percent(counts[0] + counts[1])}</b>}
          </div>
        )
      })}
    </figure>
  )
}

export function MaintenancePanel({ index }: { index: number }) {
  const p = data.panels[index]
  if (!p) return (
    <>
      <p>
        <a href="#/software?cohort=study">Browse maintenance records for 1,316 packages</a> or
        download the repository records for the maintenance analyses.
      </p>
      <p>
        <a href="./scale/repositories.csv" download>Repository coverage (CSV)</a><br/>
        <a href="./scale/figure2.csv" download>Activity and download observations (CSV)</a><br/>
        <a href="./scale/issue-coverage.csv" download>Issue sampling by repository (CSV)</a><br/>
        <a href="./scale/maintenance.zip" download>All maintenance tables and verification code (ZIP)</a>
      </p>
    </>
  )
  return (
    <>
      <p>{p.results}</p>
      {p.id === 3 || p.id === 4 ? <EvidenceBars panel={p} /> : <a href={`./scale/Figure-${p.id}.svg`} aria-label={`Open Figure ${p.id} at full size`}>
        <img src={`./scale/Figure-${p.id}.svg`} width={p.width} height={p.height} alt={p.title} loading="lazy" />
      </a>}
      <p className="caption">{p.caption}</p>
      <details>
        <summary>Data and definitions</summary>
        <p>{p.methods}</p>
        <div className="study-scroll" tabIndex={0} role="region" aria-label={p.title}>
          <table>
            <thead><tr>{p.head.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{p.rows.map(([label,...cells],i) => <tr key={i}>
              <th scope="row">{label}</th>
              {cells.map((cell,j) => <td key={j}>{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <a href={`./scale/figure${p.id}.csv`} download>Download Figure {p.id} data (CSV)</a>
        {(p.id === 3 || p.id === 4) && <p><a href={`./scale/Figure-${p.id}.svg`}>Open Figure {p.id} at full size (SVG)</a></p>}
        {p.id === 1 && (
          <p>
            <a href="./scale/longitudinal-coverage.csv" download>Five-year eligibility by repository (CSV)</a><br/>
            <a href="./scale/links.csv" download>Additional paper links and date checks (CSV)</a><br/>
            <a href="./scale/maintenance.zip" download>Monthly observations and verification code (ZIP)</a>
          </p>
        )}
        {p.id === 2 && (
          <p><a href="./scale/activity-coverage.csv" download>Activity search coverage by repository (CSV)</a></p>
        )}
        {p.id === 4 && (
          <p><a href="./scale/handover.csv" download>Handover evidence and search gaps by repository (CSV)</a></p>
        )}
      </details>
    </>
  )
}
