import data from './maintenance.json'
import './figures.css'

export const overview = data.overview

export function MaintenancePanel({ index }: { index: number }) {
  const p = data.panels[index]
  if (!p) return (
    <>
      <p>
        <a href="#/software?cohort=eligible">Browse all 1,319 included packages</a> or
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
      <a href={`./scale/Figure-${p.id}.svg`} aria-label={`Open Figure ${p.id} at full size`}>
        <img src={`./scale/Figure-${p.id}.svg`} width={p.width} height={p.height} alt={p.title} loading="lazy" />
      </a>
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
