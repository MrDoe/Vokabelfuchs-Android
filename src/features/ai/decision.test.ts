import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProviderProfile } from '../../lib/types'
import { decisionVerdict, systemOneDecision, systemOneURL } from './decision'

const profile: ProviderProfile = {
  id: 'p1',
  name: 'OpenCode',
  baseURL: 'https://raspberrypi.local:8443/opencode/v1',
  apiKey: 'sk-vokabelfuchs-local',
  model: 'hy4-flash-free',
  temperature: 0,
  jsonMode: false,
  createdAt: 1,
  updatedAt: 1,
}

afterEach(() => vi.unstubAllGlobals())

describe('systemOneDecision', () => {
  it('posts to /systemone with Jev and returns typed answers', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          model: 'jev-1.13-free',
          answers: { matches: { type: 'noul', noul: 0.9 } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const reply = await systemOneDecision(
      profile,
      'A child wrote bridge.',
      { matches: { type: 'noul', instructions: 'Is it correct?' } },
    )

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://raspberrypi.local:8443/opencode/v1/systemone')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer sk-vokabelfuchs-local' })
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'jev-1.13-free' })
    expect(reply.answers.matches.noul).toBe(0.9)
  })

  it('reports HTTP failures as AiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('bad request', { status: 400 })),
    )
    await expect(
      systemOneDecision(profile, 'x', { q: { type: 'noul', instructions: '?' } }),
    ).rejects.toMatchObject({ code: 'http', status: 400 })
  })
})

describe('systemOneURL', () => {
  it('keeps the proxy path below the configured base URL', () => {
    expect(systemOneURL('https://raspberrypi.local:8443/opencode/v1')).toBe(
      'https://raspberrypi.local:8443/opencode/v1/systemone',
    )
    expect(systemOneURL('https://api.example.com/v1')).toBe(
      'https://api.example.com/v1/systemone',
    )
  })

  it('maps direct OpenCode gateways to the Console System One endpoint', () => {
    expect(systemOneURL('https://opencode.ai/inference/openai/v1')).toBe(
      'https://opencode.ai/inference/systemone/v1/systemone',
    )
    expect(systemOneURL('https://opencode.ai/inference/go/openai/v1')).toBe(
      'https://opencode.ai/inference/systemone/v1/systemone',
    )
  })
})

describe('decisionVerdict', () => {
  it('only labels confident decisions and leaves the middle undecided', () => {
    expect(decisionVerdict(0.95)).toBe('correct')
    expect(decisionVerdict(0.05)).toBe('wrong')
    expect(decisionVerdict(0.48)).toBe('unclear')
    expect(decisionVerdict(undefined)).toBe('unclear')
  })
})
