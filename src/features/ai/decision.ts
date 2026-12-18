import type { ProviderProfile } from '../../lib/types'
import { AiError, normalizeBaseURL, type ChatContentPart } from './client'
import { fetchWithTimeout } from './http'

/**
 * Typed decisions via OpenCode Console System One (Jev). The app reaches it
 * through the same OpenCode proxy as chat completions, at `<baseURL>/systemone`,
 * or directly at the OpenCode Console System One endpoint on Android.
 * This is a hint for the teacher, never an automatic grade.
 */
export type DecisionType = 'noul' | 'choice' | 'score'

export interface DecisionQuestion {
  type: DecisionType
  instructions: string
  criteria?: Record<string, string> | string[]
}

export interface DecisionAnswer {
  type: DecisionType
  /** Probability that the `noul` statement is true (0 … 1). */
  noul?: number
  choice?: string
  score?: number | string
  [key: string]: unknown
}

export interface DecisionReply {
  model: string
  answers: Record<string, DecisionAnswer>
  usage?: { input_tokens?: number; output_tokens?: number; cost?: number }
}

export interface DecisionOptions {
  model?: string
  timeoutMs?: number
}

/**
 * Resolve the System One endpoint for a provider profile. Proxy and generic
 * gateways serve it below the configured base URL; a direct OpenCode gateway
 * (`…/inference/…/openai/v1`) uses OpenCode's dedicated System One path.
 */
export function systemOneURL(baseURL: string): string {
  const base = normalizeBaseURL(baseURL)
  const url = new URL(base)
  if (url.hostname === 'opencode.ai' && url.pathname.includes('/inference/')) {
    return new URL('/inference/systemone/v1/systemone', url.origin).toString()
  }
  return `${base}/systemone`
}

export async function systemOneDecision(
  profile: ProviderProfile,
  state: string | ChatContentPart[],
  questions: Record<string, DecisionQuestion>,
  options: DecisionOptions = {},
): Promise<DecisionReply> {
  try {
    const response = await fetchWithTimeout(
      systemOneURL(profile.baseURL),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(profile.apiKey.trim() ? { Authorization: `Bearer ${profile.apiKey.trim()}` } : {}),
        },
        body: JSON.stringify({
          model: options.model ?? 'jev-1.13-free',
          state,
          questions,
        }),
      },
      options.timeoutMs ?? 30_000,
    )
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new AiError(
        `Der Entscheidungsdienst antwortet mit HTTP ${response.status}.`,
        detail.slice(0, 400),
        undefined,
        'http',
        response.status,
      )
    }
    const data = (await response.json()) as DecisionReply
    if (!data || typeof data.answers !== 'object' || data.answers === null) {
      throw new AiError(
        'Der Entscheidungsdienst hat keine Antworten geliefert.',
        undefined,
        undefined,
        'json',
      )
    }
    return data
  } catch (error) {
    if (error instanceof AiError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AiError(
        'Der Entscheidungsdienst hat zu lange nicht geantwortet.',
        undefined,
        undefined,
        'timeout',
      )
    }
    throw new AiError(
      'Der Entscheidungsdienst ist nicht erreichbar. Prüfe Base-URL und Proxy.',
      error instanceof Error ? error.message : undefined,
      undefined,
      'network',
    )
  }
}

/** Teacher-facing verdict; low confidence stays undecided on purpose. */
export function decisionVerdict(probability: number | undefined): 'correct' | 'wrong' | 'unclear' {
  if (typeof probability !== 'number' || !Number.isFinite(probability)) return 'unclear'
  if (probability >= 0.8) return 'correct'
  if (probability <= 0.2) return 'wrong'
  return 'unclear'
}
