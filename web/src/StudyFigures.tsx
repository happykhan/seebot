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
      <a href="#/usability?section=13">Wider samples</a>
      <a href="#/usability?section=1">Pilot records</a>
      <a href="#/software">Tool records</a>
      <a href="#/methods">Methods and coverage</a>
    </nav>
    <article className="panel study study-figures">
      <h1>Using genomic software at the command line</h1>
      <p>The pilot covers 70 installations. In the larger sample, 522 of 639 installations returned interpretable responses to both a help switch and an unknown option. The same 522 underpin the <a href="#/usability?section=13">language comparison</a>.</p>
      {panels.map(p=><section key={p.id}>
        <h2 tabIndex={-1} id={'panel-'+p.id}><span>Figure {p.id}. </span>{p.title}</h2>
        <p>{p.caption}</p>
        <a href={`./review/${p.id}.svg`} aria-label={`Open Figure ${p.id} at full size`}>
          <img src={`./review/${p.id}.svg`} alt={p.title} loading="lazy" width={p.width} height={p.height}/>
        </a>
        <details>
          <summary>{p.id===9?'Exit codes for 31 commands':'Exact counts and denominators'}</summary>
          <div className="study-scroll" tabIndex={0} role="region" aria-label={p.title}>
            <table><thead><tr>{p.head.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{p.rows.map(([label,...cells],i)=><tr key={i}><th scope="row">{label}</th>{cells.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>
          </div>
        </details>
      </section>)}
      <section>
        <h2 id="panel-13" tabIndex={-1}>Wider samples</h2>
        <p>Of 1,319 included packages, 1,316 had linked READMEs. We found 1,044 possible command examples. For 216 of these, input and output terms appeared within eight lines. <a href="./review/first-read.csv" download>Review all 1,316 records (CSV)</a>.</p>
        <p>Of 522 installations with two interpretable responses, 22 returned zero for both help and an unknown option. <a href="./review/commands.csv" download>Inspect all 639 installations (CSV)</a>.</p>
        <p>We checked GitHub Actions configuration for 1,286 packages. Six remain unassessed and 27 unavailable. <a href="./review/Seebot-assessment.zip" download>Download the documentation and configuration evidence (ZIP)</a>.</p>
        <p>Repository screens count each linked repository once. Command checks count installations. Shared package names can refer to different builds.</p>
        <a href="./review/Supplement.pdf">Six supplementary figures (PDF)</a>
        <p><a href="./review/counts-v2.csv" download>Repository and command counts (CSV)</a><br/>
        <a href="./review/wider-counts.csv" download>Python counts (CSV)</a></p>
      </section>
      {children}
    </article>
  </div>
}
