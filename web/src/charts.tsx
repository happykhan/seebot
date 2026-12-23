import type { MetricPoint } from './types'
export function numeric(record: Record<string, unknown> | undefined, key: string): number | null {
  const value = record?.[key]
  return typeof value === 'number' ? value : null
}

export function formatNumber(value: number | null | undefined, unit = ''): string {
  if (value == null) return 'Not available'
  const formatted = Number.isInteger(value)
    ? value.toLocaleString()
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 })
  return unit ? `${formatted} ${unit}` : formatted
}

export function quantile(values: number[], fraction: number): number {
  const ordered = [...values].sort((a, b) => a - b)
  if (ordered.length === 1) return ordered[0]
  const position = (ordered.length - 1) * fraction
  const lower = Math.floor(position)
  const remainder = position - lower
  return ordered[lower] + (ordered[lower + 1] - ordered[lower]) * remainder
}

export function compatibleMetricLanguages(points: MetricPoint[]): string[] {
  return [
    ...new Set(points.map((point) => point.language).filter((value): value is string => Boolean(value))),
  ].sort()
}

export function selectMetricPoints(points: MetricPoint[], language: string): MetricPoint[] {
  const compatible = compatibleMetricLanguages(points)
  if (language === 'all' || !compatible.includes(language)) return points
  return points.filter((point) => point.language === language)
}
