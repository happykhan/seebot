import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getView, loadPublishedDataset, type Index } from './dataset'
import type { ObservationStatus } from './types'

export const statuses: Record<ObservationStatus | 'MISSING', string> = {
  PASS: 'Met',
  FAIL: 'Failed',
  NOT_RUN: 'Not run',
  NOT_APPLICABLE: 'N/A',
  UNTESTABLE: 'Untestable',
  ERROR: 'Audit error',
  MISSING: 'Missing',
  OBSERVED: 'Observed',
  NOT_OBSERVED: 'Not observed',
  NOT_EXISTING: 'Not present',
}
export const deps: Record<string, string> = {
  runtime_scanned: 'Scanned',
  installed_inventory_only: 'Inventory only',
  no_supported_input: 'Unsupported input',
  declared_unresolved: 'Unresolved',
  development_only: 'Development only',
  audit_error: 'Audit error',
}
export const dateLabel = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' })
export function useParams() {
  const [params, set] = useSearchParams()
  function change(values: Record<string, string>, replace = false) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) value ? next.set(key, value) : next.delete(key)
    set(next, { replace })
  }
  return { params, change }
}
export function Resource<T = Index>({
  path,
  children,
}: {
  path?: string
  children: (data: T) => ReactNode
}) {
  const [value, set] = useState<{ path?: string; data: T }>()
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    fail(false)
    const request = path ? getView<T>(path) : loadPublishedDataset()
    request
      .then((data) => {
        if (active) set({ path, data: data as T })
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [path, attempt])
  if (error)
    return (
      <div role="alert" className="panel">
        Could not load {path ? 'these observations' : 'the dataset'}.{' '}
        <button onClick={() => retry(attempt + 1)}>Retry</button>{' '}
        <a href="#/software">Software directory</a>
      </div>
    )
  if (!value || value.path !== path) return <p role="status">Loading observations…</p>
  return children(value.data)
}
export function Copy() {
  const [message, set] = useState('Copy link')
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(location.href)
          set('Link copied')
        } catch {
          set('Copy the address bar URL')
        }
        window.setTimeout(() => set('Copy link'), 2200)
      }}
    >
      {message}
    </button>
  )
}
export function Tabs({
  items,
  active,
  onSelect,
}: {
  items: string[]
  active: string
  onSelect: (item: string) => void
}) {
  return (
    <nav className="tabs" aria-label="Sections">
      {items.map((item) => (
        <button
          key={item}
          aria-current={item === active ? 'page' : undefined}
          onClick={() => onSelect(item)}
        >
          {item}
        </button>
      ))}
    </nav>
  )
}
export function Bar({ parts, total }: { parts: [string, number][]; total: number }) {
  return (
    <span className="bar" aria-hidden="true">
      {parts.map(([key, n]) => (
        <i key={key} className={key} style={{ width: `${total ? (100 * n) / total : 0}%` }} />
      ))}
    </span>
  )
}
