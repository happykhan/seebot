import records from './maintenanceRecords.json'

export type MaintenanceRecord = {
  repository: string
  revision: string
  event: string
  date: string
  source: string
  statement: string
  issues: number[] | null
  followUp: number[][] | null
  status: string
  handover: Record<string, string>
  publication: string
  pmid: string
  years: { commits: number; replies: number }[] | null
}

const byName: Record<string, MaintenanceRecord> = records
export function maintenanceRecord(name: string) {
  return Object.hasOwn(byName, name) ? byName[name] : undefined
}
