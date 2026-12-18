import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProviderProfile } from '../../lib/types'
import { testConnection } from './client'

function profile(overrides: Partial<ProviderProfile> = {}): ProviderProfile {
  return {
    id: 'p1',
    name: 'Cloudflare Workers AI',
    baseURL: 'https://api.cloudflare.com/client/v4/accounts/abc123/ai/v1',
    apiKey: 'cf-token',
    model: '@cf/google/gemma-4-26b-a4b-it',
    temperature: 0,
    jsonMode: true,
    reasoningEffort: 'high',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('testConnection', () => {
  it('falls back to a non-JSON chat probe when /models is unavailable', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(url), init })
        if (String(url).endsWith('/models')) return new Response('not found', { status: 404 })
        return new Response(
          JSON.stringify({ choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    const result = await testConnection(profile())

    expect(result).toMatchObject({ ok: true })
    expect(result.message).toContain('OK')
    expect(calls).toHaveLength(2)
    expect(calls[1].url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/abc123/ai/v1/chat/completions',
    )
    const body = JSON.parse(String(calls[1].init?.body))
    expect(body).toMatchObject({ model: '@cf/google/gemma-4-26b-a4b-it', max_tokens: 512 })
    expect(body).not.toHaveProperty('response_format')
    expect(body).not.toHaveProperty('reasoning_effort')
  })

  it('treats a truncated 2xx probe reply from a thinking model as reachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        if (String(url).endsWith('/models')) return new Response('not found', { status: 404 })
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: null, reasoning_content: 'thinking…' }, finish_reason: 'length' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    const result = await testConnection(profile({ model: 'gemini-3.5-flash-lite' }))

    expect(result).toMatchObject({ ok: true })
    expect(result.message).toContain('begrenzt')
  })
})
