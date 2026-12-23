import { db } from '../../lib/db'
import { AiError, chatCompletion, type ChatMessage } from '../ai/client'
import { extractJson } from '../ai/json'
import { useSettings } from '../settings/store'
import { prepareScanImage } from './image'
import { buildVocabScanPrompt, VOCAB_SCAN_SYSTEM_PROMPT, vocabRepairPrompt } from './prompt'
import {
  normalizeVocabPayload,
  vocabExtractionSchema,
  type ExtractedVocabItem,
  type VocabExtraction,
} from './schema'

export interface ScanResult {
  items: ExtractedVocabItem[]
  warnings: string[]
  /** True when the first reply needed a repair attempt. */
  repaired: boolean
}

/** Parse a model reply without ever trusting its shape. */
export function parseVocabResponse(raw: string): VocabExtraction {
  const payload = extractJson(raw)
  try {
    return vocabExtractionSchema.parse(normalizeVocabPayload(payload))
  } catch {
    throw new AiError('Die KI hat keine brauchbaren Vokabeln geliefert.', undefined, raw.slice(0, 500), 'json')
  }
}

function scanMessages(dataUrl: string): ChatMessage[] {
  return [
    { role: 'system', content: VOCAB_SCAN_SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'text', text: buildVocabScanPrompt() },
        // Already downscaled; no EXIF/GPS metadata leaves the device.
        { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
      ],
    },
  ]
}

function visionHint(error: unknown): Error {
  if (!(error instanceof Error)) return new Error('Die KI konnte die Seite nicht lesen.')
  if (error instanceof AiError) {
    return new AiError(
      `${error.message} Falls das Modell keine Bilder lesen kann, wähle ein vision-fähiges Scan-Modell.`,
      error.detail,
      error.raw,
      error.code,
      error.status,
    )
  }
  return error
}

/**
 * Capture → prepare → read → validate → (one repair) → drafts.
 * The photo is never written to IndexedDB and goes only to the configured
 * OpenAI-compatible provider.
 */
export async function scanVocabPage(
  file: File,
  onProgress?: (label: string) => void,
): Promise<ScanResult> {
  onProgress?.('Bild wird vorbereitet …')
  const prepared = await prepareScanImage(file)

  const settings = useSettings.getState()
  const activeId = settings.activeProviderId
  const active = (activeId ? await db.providers.get(activeId) : undefined) ??
    (await db.providers.toCollection().first())
  if (!active) {
    throw new AiError('Bitte lege zuerst in der KI-Anbindung einen Anbieter an.')
  }
  const messages = scanMessages(prepared.dataUrl)
  const options = { timeoutMs: 120_000, retries: 1, temperature: 0 }

  onProgress?.('Die KI liest die Seite …')
  let raw: string
  try {
    raw = await chatCompletion(active, messages, options)
  } catch (error) {
    throw visionHint(error)
  }

  try {
    const parsed = parseVocabResponse(raw)
    if (parsed.items.length === 0) throw new AiError('Auf dem Foto wurden keine Vokabeln gefunden.')
    return { ...parsed, repaired: false }
  } catch (firstError) {
    if (firstError instanceof AiError && firstError.message.includes('keine Vokabeln')) throw firstError
    // One repair attempt: malformed replies are common with small vision models.
    onProgress?.('Die KI korrigiert ihre Antwort …')
    let repairedRaw: string
    try {
      repairedRaw = await chatCompletion(
        active,
        [...messages, { role: 'assistant', content: raw }, { role: 'user', content: vocabRepairPrompt(raw) }],
        options,
      )
    } catch (error) {
      throw visionHint(error)
    }
    const parsed = parseVocabResponse(repairedRaw)
    if (parsed.items.length === 0) throw new AiError('Auf dem Foto wurden keine Vokabeln gefunden.')
    return { ...parsed, repaired: true }
  }
}
