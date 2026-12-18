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
const CLOUDFLARE_DIRECT_BASE = 'https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1'
const CLOUDFLARE_MODEL = '@cf/google/gemma-4-26b-a4b-it'
const OPENROUTER_FREE_VISION_MODEL = 'google/gemma-4-26b-a4b-it:free'
const GOOGLE_OPENAI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai'
const GOOGLE_OPENAI_MODEL = 'gemini-3.5-flash-lite'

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
  const cloudflareDirect = native
    ? {
        baseURL: CLOUDFLARE_DIRECT_BASE,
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
      draft: {
        name: 'OpenRouter',
        baseURL: 'https://openrouter.ai/api/v1',
        model: OPENROUTER_FREE_VISION_MODEL,
      },
      note: 'Kostenloses Vision-Modell (Gemma 4 26B); 50 Requests/Tag, mit mindestens 10 $ Credits 1.000/Tag. Free-Modelle ggf. in den OpenRouter-Datenschutzeinstellungen freischalten.',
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
      label: 'Google Gemini',
      draft: {
        name: 'Google Gemini',
        baseURL: GOOGLE_OPENAI_BASE,
        model: GOOGLE_OPENAI_MODEL,
        jsonMode: false,
        decisionEnabled: false,
      },
      note: 'Kostenloses Kontingent in Google AI Studio (Limits je Modell); Free-Tier-Inhalte werden laut Google zur Produktverbesserung genutzt. Alternativ z. B. gemini-3.8-flash.',
    },
    {
      label: 'Cloudflare Workers AI',
      draft: {
        name: 'Cloudflare Workers AI',
        ...cloudflareDirect,
        model: CLOUDFLARE_MODEL,
        decisionEnabled: false,
      },
      note: native
        ? 'Kostenlos bis 10.000 Neurons/Tag. ACCOUNT_ID in der Base-URL durch die Cloudflare-Account-ID ersetzen; API-Token mit Workers AI Read/Edit eintragen.'
        : 'Cloudflare erlaubt kein CORS im Browser: in .env OPENCODE_BASE=https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1 und OPENCODE_API_KEY=<Cloudflare-Token> setzen, dann dev:lan starten.',
      useOriginProxy: !native,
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
