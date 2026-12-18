import { describe, expect, it } from 'vitest'
import { providerPresets } from './presets'

describe('providerPresets', () => {
  it('routes OpenCode and NVIDIA through the same-origin proxy on the web', () => {
    const presets = providerPresets(false)
    const opencode = presets.find((preset) => preset.label === 'OpenCode')
    const nvidia = presets.find((preset) => preset.label === 'NVIDIA (lokaler Proxy)')

    expect(opencode?.useOriginProxy).toBe(true)
    expect(opencode?.draft).toMatchObject({
      model: 'hy4-flash-free',
      apiKey: 'sk-vokabelfuchs-local',
      decisionEnabled: true,
    })
    expect(nvidia?.useOriginProxy).toBe(true)
    expect(nvidia?.draft.apiKey).toBe('sk-vokabelfuchs-local')
  })

  it('addresses OpenCode and NVIDIA directly on Android', () => {
    const presets = providerPresets(true)
    const opencode = presets.find((preset) => preset.label === 'OpenCode')
    const nvidia = presets.find((preset) => preset.label === 'NVIDIA NIM')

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
  })
})
