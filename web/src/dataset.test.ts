import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadPublishedDataset } from './dataset'

afterEach(() => vi.unstubAllGlobals())

describe('loadPublishedDataset', () => {
  it('bypasses stale deployment caches', async () => {
    const payload = { schema_version: 2, projects: [] }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ version: 'abc' }) })
      .mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(payload),
      })
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadPublishedDataset()).resolves.toEqual({ ...payload, version: 'abc' })
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('views/manifest.json'), {
      cache: 'no-cache',
    })
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('views/abc/index.json'), {
      cache: 'default',
    })
  })
})
