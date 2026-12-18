/**
 * Built-in provider presets. The browser/PWA build reaches OpenCode and NVIDIA
 * through the same-origin Node proxy (because of CORS); the native app has no
 * proxy, so it addresses the gateways directly and relies on CapacitorHttp to
 * bypass CORS.
 */
export interface ProviderDraft {
  name: string
  baseURL: string
  apiKey: string
  model: string
  temperature: number
  jsonMode: boolean
  decisionEnabled: boolean
  /** '' means: let the provider decide. */
  reasoningEffort: string
  /** '' means: automatic budget; otherwise a numeric output-token cap. */
  maxOutputTokens: string
  /** '' means: choose from the reasoning-effort setting. */
  outputTokenParam: '' | 'max_tokens' | 'max_completion_tokens'
}

export interface ProviderPreset {
  label: string
  note: string
  /** On the web, rewrite the base URL to the same-origin `/opencode/v1` proxy. */
  useOriginProxy?: boolean
  draft: Partial<ProviderDraft>
}

const OPENCODE_DIRECT_BASE = 'https://opencode.ai/inference/openai/v1'
const NVIDIA_DIRECT_BASE = 'https://integrate.api.nvidia.com/v1'
const NVIDIA_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b'

export function providerPresets(native: boolean): ProviderPreset[] {
  const opencodeDirect = native
    ? {
        baseURL: OPENCODE_DIRECT_BASE,
        apiKey: '',
      }
    : {
        baseURL: 'http://localhost:8081/v1',
        apiKey: 'sk-vokabelfuchs-local',
      }
  const nvidiaDirect = native
    ? {
        baseURL: NVIDIA_DIRECT_BASE,
        apiKey: '',
      }
    : {
        baseURL: 'http://localhost:8081/v1',
        apiKey: 'sk-vokabelfuchs-local',
      }

  return [
    {
      label: 'OpenAI',
      draft: { name: 'OpenAI', baseURL: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
      note: 'API-Key von platform.openai.com',
    },
    {
      label: 'OpenRouter',
      draft: { name: 'OpenRouter', baseURL: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
      note: 'Viele Modelle mit einem Schlüssel',
    },
    {
      label: 'Groq',
      draft: { name: 'Groq', baseURL: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
      note: 'Sehr schnell, großzügiges Kontingent',
    },
    {
      label: 'Ollama (Mac/PC im LAN)',
      draft: { name: 'Ollama', baseURL: 'http://192.168.1.10:11434/v1', model: 'llama3.1', apiKey: 'ollama' },
      note: 'IP des Rechners eintragen – nicht localhost',
    },
    {
      label: 'LM Studio',
      draft: { name: 'LM Studio', baseURL: 'http://192.168.1.10:1234/v1', model: 'local-model', apiKey: 'lmstudio' },
      note: 'Server im LAN starten und IP eintragen',
    },
    {
      label: 'OpenCode',
      draft: {
        name: 'OpenCode',
        ...opencodeDirect,
        model: 'hy4-flash-free',
        reasoningEffort: 'high',
        decisionEnabled: true,
      },
      note: native
        ? 'Schlüssel von opencode.ai – die Android-App verbindet direkt ohne lokalen Proxy.'
        : 'Allgemeiner OpenCode-Proxy mit konfigurierbarem Upstream; Base-URL ist /opencode/v1 derselben Origin',
      useOriginProxy: !native,
    },
    {
      label: native ? 'NVIDIA NIM' : 'NVIDIA (lokaler Proxy)',
      draft: {
        name: 'NVIDIA NIM',
        ...nvidiaDirect,
        model: NVIDIA_MODEL,
        decisionEnabled: false,
      },
      note: native
        ? 'API-Key von build.nvidia.com – die Android-App umgeht CORS nativ.'
        : 'NVIDIA-API hat keine CORS-Header → nur über lokalen Proxy. .env: OPENCODE_API_KEY=nvapi-… und OPENCODE_BASE=https://integrate.api.nvidia.com/v1 setzen, dann dev:lan starten.',
      useOriginProxy: !native,
    },
  ]
}
