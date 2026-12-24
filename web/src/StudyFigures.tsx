import { useEffect } from 'react'
import { useParams } from './common'
import panels from './panels.json'
import './figures.css'

export function StudyFigures({children}:{children:React.ReactNode}) {
  const {params}=useParams()
  const requested=Number(params.get('section'))
  const number=requested
  useEffect(()=>{
    if(number) document.getElementById('panel-'+number)?.focus()
  },[number])
  return <div className="reading study-layout">
    <nav aria-label="Usability contents">
      {panels.map(p=><a key={p.id} href={`#/usability?section=${p.id}`}>{p.short}</a>)}
      <a href="#/usability?section=13">Evidence tables</a>
      <a href="#/usability?section=2">Command behaviour</a>
      <a href="#/usability?section=1">Help text</a>
      <a href="#/usability?section=3">Python diagnostics</a>
      <a href="#/software">Tool records</a>
      <a href="#/methods">Methods and coverage</a>
    </nav>
    <article className="panel study study-figures">
      <h1>Using genomic software at the command line</h1>
      <p>We examined documentation in 1,314 repositories and tested 675 builds of 666 included packages.
        Among 555 builds with paired responses, 526 returned zero for help and a nonzero status for an unknown option.
        Another 24 returned zero for both requests and five returned nonzero for both.</p>
      {panels.map(p=><section key={p.id}>
        <h2 tabIndex={-1} id={'panel-'+p.id}><span>Figure {p.id}. </span>{p.title}</h2>
        <p>{p.results}</p>
        <a href={`./scale/Figure-${p.id}.svg`} aria-label={`Open Figure ${p.id} at full size`}>
          <img src={`./scale/Figure-${p.id}.svg`} alt={p.title} loading="lazy" width={p.width} height={p.height}/>
        </a>
        <p className="caption">{p.caption}</p>
        <details>
          <summary>{p.id===9?'Exit codes for 17 commands':'Exact counts and denominators'}</summary>
          <p>{p.methods}</p>
          <div className="study-scroll" tabIndex={0} role="region" aria-label={p.title}>
            <table><thead><tr>{p.head.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{p.rows.map(([label,...cells],i)=><tr key={i}><th scope="row">{label}</th>{cells.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>
          </div>
        </details>
      </section>)}
      <section>
        <h2 id="panel-13" tabIndex={-1}>Evidence tables</h2>
        <p>Of 1,319 included packages, 1,316 had linked READMEs. We found 1,044 possible command examples. For 216 of these, input and output terms appeared within eight lines. <a href="./review/first-read.csv" download>Review all 1,316 records (CSV)</a>.</p>
        <p><a href="./scale/pairs.csv" download>Command responses for all 675 tested builds (CSV)</a><br/>
          <a href="./scale/help-markers.csv" download>Original help screens and exclusion states (CSV)</a><br/>
          <a href="#/software?cohort=command">Browse all 675 tested builds</a><br/>
          <a href="#/software?coverage=matched">17 commands with matched file controls</a><br/>
          <a href="#/software?coverage=lint">88 comparable Python source assessments</a><br/>
          <a href="./scale/language.csv" download>Paired responses by repository language (CSV)</a><br/>
          <a href="./scale/figure9.csv" download>Matched file controls (CSV)</a></p>
        <p>Repository screens count each linked repository once. Command checks count installations. Shared package names can refer to different builds.</p>
        <a href="./scale/Figures-6-12.pdf">Figures 6–12 (PDF)</a>
        <p><a href="./scale/usability.zip" download>Evidence and offline verification for Figures 6–12 (ZIP)</a></p>
        <p><a href="./scale/evidence.csv" download>Figure data and assessment coverage (CSV)</a></p>
      </section>
      {children}
    </article>
  </div>
}
