import type { Dataset, ProjectSummary, SourceSnapshot } from './types'

export const dataRoot = `${import.meta.env.BASE_URL}data/`
export type HistoryRow = {
  id: string
  date: string
  language: string
  metrics: SourceSnapshot['metrics']
}
export type Index = Omit<Dataset, 'aggregate' | 'projects'> & {
  aggregate: Omit<Dataset['aggregate'], 'metric_points' | 'native_rules'>
  projects: DirectoryEntry[]
  version: string
}
export type DirectoryEntry = Pick<
  ProjectSummary,
  'id' | 'name' | 'description' | 'category' | 'tags' | 'primary_language' | 'languages' | 'labels'
> & {
  repository: Pick<ProjectSummary['repository'], 'snapshot_date' | 'practices'>
  contracts: Pick<ProjectSummary['contracts'][number], 'check_id' | 'status'>[]
  dependency_advisories: Pick<ProjectSummary['dependency_advisories'], 'observed'>
  source_snapshots: Pick<SourceSnapshot, 'snapshot_date' | 'status' | 'metrics' | 'language'>[]
}

export async function getView<T>(path: string): Promise<T> {
  const response = await fetch(`${dataRoot}views/${path}.json`, {
    cache: path === 'manifest' ? 'no-cache' : 'default',
  })
  if (!response.ok) throw new Error(`Dataset returned ${response.status}`)
  return response.json()
}

export async function loadPublishedDataset(): Promise<Index> {
  const { version } = await getView<{ version: string }>('manifest')
  return { ...(await getView<Index>(`${version}/index`)), version }
}
