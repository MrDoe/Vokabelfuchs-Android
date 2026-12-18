import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchWithTimeout } from './http'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('fetchWithTimeout', () => {
  it('returns the response when fetch settles in time', async () => {
    const response = new Response('{"ok":true}', { status: 200 })
    vi.stubGlobal('fetch', vi.fn(async () => response))

    await expect(fetchWithTimeout('https://example.test', {}, 5_000)).resolves.toBe(response)
  })

  it('rejects with an AbortError even when fetch ignores the abort signal', async () => {
    vi.useFakeTimers()
    // Mimics CapacitorHttp on Android, which never listens to init.signal.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    )

    const pending = fetchWithTimeout('https://example.test', {}, 1_000)
    const expectation = expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(1_000)
    await expectation
  })
})
