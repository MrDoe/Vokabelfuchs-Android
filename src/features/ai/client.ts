import type { ProviderProfile } from '../../lib/types'
import { fetchWithTimeout } from './http'

/** Machine-readable reason, used to decide whether a retry can help. */
export type AiErrorCode = 'truncated' | 'empty' | 'json' | 'http' | 'network' | 'timeout'

export class AiError extends Error {
  readonly detail?: string
  readonly raw?: string
  readonly code?: AiErrorCode
  readonly status?: number
  readonly retryAfterMs?: number

  constructor(
    message: string,
    detail?: string,
    raw?: string,
    code?: AiErrorCode,
    status?: number,
    retryAfterMs?: number,
  ) {
    super(message)
    this.name = 'AiError'
    this.detail = detail
    this.raw = raw
    this.code = code
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

export interface ChatTextPart {
  type: 'text'
  text: string
}

export interface ChatImagePart {
  type: 'image_url'
  image_url: { url: string; detail?: 'low' | 'high' }
}

export type ChatContentPart = ChatTextPart | ChatImagePart

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  /** Plain text for generation, or multimodal parts for page scans. */
  content: string | ChatContentPart[]
}

/** Accept host-only URLs and API paths; append /v1 only when no path is given. */
export function normalizeBaseURL(raw: string): string {
  const value = raw.trim()
  if (!value) throw new AiError('Bitte eine Base-URL eingeben (z. B. https://api.openai.com/v1).')
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`
  let url: URL
  try {
    url = new URL(withProtocol)
  } catch {
    throw new AiError('Die Base-URL ist keine gültige Adresse.')
  }
  if (url.pathname === '' || url.pathname === '/') url.pathname = '/v1'
  return url.toString().replace(/\/+$/, '')
}

function headersFor(profile: ProviderProfile): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (profile.apiKey.trim()) headers.Authorization = `Bearer ${profile.apiKey.trim()}`
  return headers
}

async function readError(response: Response): Promise<string> {
  try {
    const text = await response.text()
    return text.slice(0, 400)
  } catch {
    return ''
  }
}

export interface ChatOptions {
  temperature?: number
  maxTokens?: number
  timeoutMs?: number
  /** Retries for transient failures (network, 429, 5xx). Default 1. */
  retries?: number
  /** Base backoff in milliseconds; doubles per retry. Default 1500. */
  retryDelayMs?: number
}

export interface ChatReply {
  text: string
  /** Provider finish reason, e.g. "length" when the output was truncated. */
  finishReason?: string
  /** Short preview of a reasoning model's thinking, when the provider sends it. */
  reasoning?: string
  /** Total completion tokens reported by the provider, if available. */
  completionTokens?: number
  /** Portion of the completion spent on thinking, if reported by the provider. */
  reasoningTokens?: number
}

/**
 * Reasoning endpoints (OpenAI o-series, OpenCode reasoning models, …) expect `max_completion_tokens`;
 * classic chat endpoints expect `max_tokens`. Sending both is rejected by strict
 * gateways, so pick exactly one and keep the other as a one-shot fallback.
 */
export function outputTokenParamFor(
  profile: ProviderProfile,
): 'max_tokens' | 'max_completion_tokens' {
  if (profile.outputTokenParam) return profile.outputTokenParam
  return profile.reasoningEffort ? 'max_completion_tokens' : 'max_tokens'
}

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000)
  const date = Date.parse(value)
  if (Number.isFinite(date)) return Math.max(0, date - Date.now())
  return undefined
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof AiError)) return false
  if (error.code === 'network') return true
  // Timeouts are not retried: a second long run only doubles the waiting time.
  return error.status !== undefined && RETRYABLE_STATUS.has(error.status)
}

function retryDelay(error: unknown, base: number, attempt: number): number {
  const hinted = error instanceof AiError ? error.retryAfterMs : undefined
  if (hinted && hinted > 0) return Math.min(hinted, 30_000)
  const exponential = base * 2 ** attempt
  return exponential + Math.round(Math.random() * base * 0.2)
}

async function requestChatCompletion(
  profile: ProviderProfile,
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<ChatReply> {
  const base = normalizeBaseURL(profile.baseURL)
  if (!profile.model.trim()) throw new AiError('Bitte ein Modell eintragen.')
  const timeoutMs = options.timeoutMs ?? 120_000
  const selectedParam = outputTokenParamFor(profile)
  const alternateParam = selectedParam === 'max_tokens' ? 'max_completion_tokens' : 'max_tokens'
  const maxTokens = options.maxTokens ?? profile.maxOutputTokens
  const send = (param: typeof selectedParam) =>
    fetchWithTimeout(
      `${base}/chat/completions`,
      {
        method: 'POST',
        headers: headersFor(profile),
        body: JSON.stringify({
          model: profile.model,
          messages,
          temperature: options.temperature ?? profile.temperature,
          [param]: maxTokens,
          stream: false,
          ...(profile.jsonMode ? { response_format: { type: 'json_object' } } : {}),
          ...(profile.reasoningEffort
            ? { reasoning_effort: profile.reasoningEffort }
            : {}),
        }),
      },
      timeoutMs,
    )

  let response: Response
  let detailOverride: string | undefined
  try {
    response = await send(selectedParam)
    // Some gateways only accept one of the two output-token field names.
    // A 400 is cheap to retry with the alternate name; anything else is a
    // real error and falls through to the normal status handling below.
    if (response.status === 400 && maxTokens != null) {
      detailOverride = await readError(response)
      response = await send(alternateParam)
      detailOverride = undefined
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AiError(
        'Der Anbieter hat zu lange nicht geantwortet. Bitte später erneut versuchen.',
        undefined,
        undefined,
        'timeout',
      )
    }
    throw new AiError(
      'Der Anbieter ist nicht erreichbar. Prüfe Base-URL und Internetverbindung.',
      error instanceof Error ? error.message : undefined,
      undefined,
      'network',
    )
  }

  if (!response.ok) {
    const detail = detailOverride ?? (await readError(response))
    const status = response.status
    const retryAfterMs = parseRetryAfter(response.headers?.get?.('retry-after') ?? null)
    if (status === 401 || status === 403) {
      throw new AiError('Der API-Schlüssel wurde abgelehnt.', detail, undefined, 'http', status)
    }
    if (status === 404) {
      throw new AiError(
        'Der Endpunkt wurde nicht gefunden. Prüfe die Base-URL und das Modell.',
        detail,
        undefined,
        'http',
        status,
      )
    }
    if (status === 429) {
      throw new AiError(
        'Das Anfrage-Limit ist erreicht. Bitte kurz warten.',
        detail,
        undefined,
        'http',
        status,
        retryAfterMs,
      )
    }
    throw new AiError(
      `Der Anbieter antwortet mit HTTP ${status}.`,
      detail,
      undefined,
      'http',
      status,
      retryAfterMs,
    )
  }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new AiError('Die Antwort des Anbieters war kein gültiges JSON.', undefined, undefined, 'json')
  }

  const payload = data as {
    choices?: Array<{
      message?: { content?: unknown; reasoning_content?: unknown }
      text?: string
      finish_reason?: unknown
    }>
    usage?: {
      completion_tokens?: number
      output_tokens?: number
      completion_tokens_details?: { reasoning_tokens?: number }
      output_tokens_details?: { reasoning_tokens?: number }
      reasoning_tokens?: number
    }
  }
  const choices = payload.choices
  const completionTokens =
    typeof payload.usage?.completion_tokens === 'number'
      ? payload.usage.completion_tokens
      : typeof payload.usage?.output_tokens === 'number'
        ? payload.usage.output_tokens
        : undefined
  const reasoningRaw =
    payload.usage?.completion_tokens_details?.reasoning_tokens ??
    payload.usage?.output_tokens_details?.reasoning_tokens ??
    payload.usage?.reasoning_tokens
  const reasoningTokens = typeof reasoningRaw === 'number' ? reasoningRaw : undefined
  const choice = choices?.[0]
  const content = choice?.message?.content
  let text = ''
  if (typeof content === 'string') {
    text = content
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object' && 'text' in part) return String(part.text)
        return ''
      })
      .join('')
  } else if (typeof choice?.text === 'string') {
    text = choice.text
  }

  const finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined
  const reasoningValue = choice?.message?.reasoning_content
  const reasoning =
    typeof reasoningValue === 'string' && reasoningValue.trim()
      ? reasoningValue.slice(0, 2000)
      : undefined
  // Reasoning models can leave `content` empty while the answer
  // sits in `reasoning_content`. Use it as a fallback before giving up — but
  // not when the budget ran out, because then it only contains partial thoughts.
  if (!text.trim() && finishReason !== 'length' && typeof reasoningValue === 'string') {
    text = reasoningValue
  }

  if (!text.trim()) {
    throw new AiError(
      finishReason === 'length'
        ? 'Die KI hat das Token-Limit erreicht, bevor eine Antwort entstand.'
        : 'Der Anbieter hat eine leere Antwort geliefert.',
      undefined,
      undefined,
      finishReason === 'length' ? 'truncated' : 'empty',
    )
  }
  return { text: text.trim(), finishReason, reasoning, completionTokens, reasoningTokens }
}

/**
 * Send a chat request and retry transient failures once (network errors,
 * 429 and 5xx). Timeouts are not retried. Retries honour `Retry-After` when
 * the provider sends it.
 */
export async function chatCompletionDetailed(
  profile: ProviderProfile,
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<ChatReply> {
  const retries = Math.max(0, options.retries ?? 1)
  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await requestChatCompletion(profile, messages, options)
    } catch (error) {
      lastError = error
      if (attempt >= retries || !isRetryable(error)) break
      await sleep(retryDelay(error, options.retryDelayMs ?? 1500, attempt))
    }
  }
  throw lastError
}

export async function chatCompletion(
  profile: ProviderProfile,
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<string> {
  const reply = await chatCompletionDetailed(profile, messages, options)
  return reply.text
}

export async function testConnection(
  profile: ProviderProfile,
): Promise<{ ok: boolean; message: string; models?: string[] }> {
  let base: string
  try {
    base = normalizeBaseURL(profile.baseURL)
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Ungültige URL.' }
  }

  try {
    const response = await fetchWithTimeout(`${base}/models`, { headers: headersFor(profile) }, 25_000)
    if (response.ok) {
      const data = (await response.json()) as { data?: Array<{ id?: string }> }
      const ids = Array.isArray(data.data)
        ? [...new Set(data.data.map((model) => model.id).filter((id): id is string => Boolean(id)))].sort(
            (a, b) => a.localeCompare(b),
          )
        : []
      if (ids.length === 0) {
        return { ok: true, message: 'Verbindung steht. Der Anbieter nennt keine Modellliste.', models: [] }
      }
      const hasModel = ids.includes(profile.model)
      return {
        ok: true,
        message: hasModel
          ? `Verbindung steht. ${ids.length} Modelle verfügbar, „${profile.model}" ist dabei.`
          : `Verbindung steht, aber „${profile.model}" ist nicht in der Modellliste.`,
        models: ids,
      }
    }

    // Some gateways (e.g. Cloudflare and Gemini) do not expose /models. Try a
    // small chat request instead. Thinking models may spend the tiny budget
    // before answering, so a 2xx reply cut off by the probe still counts.
    try {
      const reply = await chatCompletion(
        { ...profile, temperature: 0, jsonMode: false, reasoningEffort: undefined },
        [{ role: 'user', content: 'Antworte nur mit dem Wort OK.' }],
        { maxTokens: 512, timeoutMs: 30_000 },
      )
      return { ok: true, message: `Verbindung steht. Modell antwortet: „${reply.slice(0, 40)}"` }
    } catch (error) {
      if (
        error instanceof AiError &&
        (error.code === 'truncated' || error.code === 'empty')
      ) {
        return { ok: true, message: 'Verbindung steht. Das Modell hat geantwortet (Testantwort begrenzt).' }
      }
      throw error
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, message: 'Zeitüberschreitung. Bitte URL und Netzwerk prüfen.' }
    }
    if (error instanceof AiError) return { ok: false, message: error.message }
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Unbekannter Verbindungsfehler.',
    }
  }
}
