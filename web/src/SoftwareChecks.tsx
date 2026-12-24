export type Observation = {
  url?:string; command?:string; example?:string; inputNearby?:string; outputNearby?:string;
  ci?:string; matched?:string; helpExit?:string; nonzero?:string; artifact?:string
}
export function SoftwareChecks({data:x, showCommand = true}:{data?:Observation; showCommand?:boolean}){
  if(!x)return null
  return <div style={{maxWidth:'68ch',overflowWrap:'anywhere'}} role="region" aria-label="Software checks">
    {x.url&&<p><strong>README.</strong> {x.example?<><a href={x.url+'#L'+x.example}>Line {x.example}</a> contains a possible example of <code>{x.command}</code>. {x.inputNearby&&x.outputNearby?'Input and output terms both appear within eight lines.':'The search did not find both input and output terms within eight lines.'} We did not run the example.</>:<>We found no formatted example matching <code>{x.command}</code> in the <a href={x.url}>reviewed README</a>.</>}</p>}
    {x.ci&&<p><strong>GitHub Actions.</strong> {x.ci} We checked configuration only.</p>}
    {showCommand&&x.artifact&&<p><strong>Outside study scope.</strong> {x.matched==='yes'?`Help returned ${x.helpExit==='yes'?'zero':'a nonzero exit code'}. The unknown option returned ${x.nonzero==='yes'?'a nonzero exit code':'zero'}.`:'We could not compare both exit codes for this build.'} <small>Build SHA-256: {x.artifact}</small></p>}
    <p><a href="#/usability?section=13">View assessment methods and counts</a></p>
  </div>
}
