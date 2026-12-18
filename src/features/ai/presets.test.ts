import { describe, expect, it } from 'vitest'
import { providerPresets } from './presets'

describe('providerPresets', () => {
  it('routes OpenCode, NVIDIA and Cloudflare through the same-origin proxy on the web', () => {
    const presets = providerPresets(false)
    const opencode = presets.find((preset) => preset.label === 'OpenCode')
    const nvidia = presets.find((preset) => preset.label === 'NVIDIA (lokaler Proxy)')
    const cloudflare = presets.find((preset) => preset.label === 'Cloudflare Workers AI')

    expect(opencode?.useOriginProxy).toBe(true)
    expect(opencode?.draft).toMatchObject({
      model: 'hy4-flash-free',
      apiKey: 'sk-vokabelfuchs-local',
      decisionEnabled: true,
    })
    expect(nvidia?.useOriginProxy).toBe(true)
    expect(nvidia?.draft.apiKey).toBe('sk-vokabelfuchs-local')
    expect(cloudflare?.useOriginProxy).toBe(true)
    expect(cloudflare?.draft).toMatchObject({
      model: '@cf/google/gemma-4-26b-a4b-it',
      apiKey: 'sk-vokabelfuchs-local',
      decisionEnabled: false,
    })
  })

  it('addresses OpenCode, NVIDIA and Cloudflare directly on Android', () => {
    const presets = providerPresets(true)
    const opencode = presets.find((preset) => preset.label === 'OpenCode')
    const nvidia = presets.find((preset) => preset.label === 'NVIDIA NIM')
    const cloudflare = presets.find((preset) => preset.label === 'Cloudflare Workers AI')

    expect(opencode?.useOriginProxy).toBeFalsy()
    expect(opencode?.draft).toMatchObject({
      baseURL: 'https://opencode.ai/inference/openai/v1',
      apiKey: '',
      model: 'hy4-flash-free',
      decisionEnabled: true,
    })
    expect(nvidia?.useOriginProxy).toBeFalsy()
    expect(nvidia?.draft).toMatchObject({
      baseURL: 'https://integrate.api.nvidia.com/v1',
      apiKey: '',
    })
    expect(cloudflare?.useOriginProxy).toBeFalsy()
    expect(cloudflare?.draft).toMatchObject({
      baseURL: 'https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1',
      apiKey: '',
      model: '@cf/google/gemma-4-26b-a4b-it',
      decisionEnabled: false,
    })
  })

  it('offers the free OpenRouter vision model for photo scans', () => {
    for (const native of [false, true]) {
      const openrouter = providerPresets(native).find((preset) => preset.label === 'OpenRouter')
      expect(openrouter?.draft).toMatchObject({
        baseURL: 'https://openrouter.ai/api/v1',
        model: 'google/gemma-4-26b-a4b-it:free',
      })
    }
  })

  it('includes a free vision Google Gemini preset', () => {
    for (const native of [false, true]) {
      const google = providerPresets(native).find((preset) => preset.label === 'Google Gemini')
      expect(google?.useOriginProxy).toBeFalsy()
      expect(google?.draft).toMatchObject({
        baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: 'gemini-3.5-flash-lite',
        jsonMode: false,
        decisionEnabled: false,
      })
    }
  })
})
