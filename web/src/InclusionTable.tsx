export function InclusionTable() {
  return (
    <p>
      <a href={`${import.meta.env.BASE_URL}Seebot-Table-S1.csv`} download>
        Download Supplementary Table S1: package inclusion decisions (CSV)
      </a>
      <br />
      All 2,298 candidates are listed with their inclusion status, reason, command and sources.
      “No” includes cases with insufficient evidence. The download analysis covers all candidates.
    </p>
  )
}
