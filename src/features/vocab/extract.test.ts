import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderProfile } from '../../lib/types'
import type { ChatMessage, ChatOptions } from '../ai/client'

const harness = vi.hoisted(() => ({
  provider: undefined as unknown as ProviderProfile,
  calls: [] as Array<{ profile: ProviderProfile; messages: ChatMessage[]; options: ChatOptions }>,
  reply: '',
}))

vi.mock('../../lib/db', () => ({
  db: {
    providers: {
      get: vi.fn(async (id: string) => (id === harness.provider.id ? harness.provider : undefined)),
      toCollection: () => ({ first: vi.fn(async () => harness.provider) }),
    },
  },
}))

vi.mock('../settings/store', () => ({
  useSettings: { getState: () => ({ activeProviderId: harness.provider.id }) },
}))

vi.mock('../ai/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../ai/client')>()
  return {
    ...actual,
    chatCompletion: vi.fn(async (profile: ProviderProfile, messages: ChatMessage[], options: ChatOptions = {}) => {
      harness.calls.push({ profile, messages, options })
      return harness.reply
    }),
  }
})

vi.mock('./image', () => ({
  prepareScanImage: vi.fn(async () => ({
    dataUrl: 'data:image/jpeg;base64,AAAA',
    width: 100,
    height: 100,
  })),
}))

import { scanVocabPage } from './extract'

describe('scanVocabPage', () => {
  beforeEach(() => {
    harness.provider = {
      id: 'p1',
      name: 'OpenCode Go',
      baseURL: 'https://raspberrypi.local:8443/opencode/v1',
      apiKey: 'key',
      model: 'hy4-flash-free',
      temperature: 0,
      jsonMode: false,
      reasoningEffort: 'high',
      createdAt: 1,
      updatedAt: 1,
    }
    harness.calls = []
    harness.reply = '{"items":[{"german":"Haus","english":"house"}],"warnings":[]}'
  })

  it('uses the configured provider model instead of a separate scan model', async () => {
    const result = await scanVocabPage(new File(['x'], 'page.jpg', { type: 'image/jpeg' }))

    expect(result.items[0].german).toBe('Haus')
    expect(harness.calls).toHaveLength(1)
    expect(harness.calls[0].profile).toBe(harness.provider)
    expect(harness.calls[0].profile.model).toBe('hy4-flash-free')
    expect(harness.calls[0].options).not.toHaveProperty('maxTokens')
  })

  it('leaves the provider token cap to the AI client', async () => {
    harness.provider.maxOutputTokens = 7000

    await scanVocabPage(new File(['x'], 'page.jpg', { type: 'image/jpeg' }))

    expect(harness.calls[0].options).not.toHaveProperty('maxTokens')
  })
})
