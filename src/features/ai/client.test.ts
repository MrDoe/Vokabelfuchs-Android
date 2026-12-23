import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProviderProfile } from '../../lib/types'
import { chatCompletion, testConnection } from './client'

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

describe('chatCompletion token limits', () => {
  function stubChat(calls: Array<{ url: string; init?: RequestInit }>) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(url), init })
        return new Response(
          JSON.stringify({ choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )
  }

  it('omits the token field when no cap is configured', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    stubChat(calls)

    await chatCompletion(
      profile({ maxOutputTokens: undefined, reasoningEffort: undefined }),
      [{ role: 'user', content: 'OK' }],
    )

    const body = JSON.parse(String(calls[0].init?.body))
    expect(body).not.toHaveProperty('max_tokens')
    expect(body).not.toHaveProperty('max_completion_tokens')
  })

  it('uses the provider cap and honors a per-call override', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    stubChat(calls)
    const provider = profile({ maxOutputTokens: 7000, reasoningEffort: undefined })

    await chatCompletion(provider, [{ role: 'user', content: 'OK' }])
    await chatCompletion(provider, [{ role: 'user', content: 'OK' }], { maxTokens: 512 })

    expect(JSON.parse(String(calls[0].init?.body)).max_tokens).toBe(7000)
    expect(JSON.parse(String(calls[1].init?.body)).max_tokens).toBe(512)
  })
})
