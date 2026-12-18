import {
  CheckCircle,
  CircleNotch,
  Flask,
  PencilSimple,
  Plus,
  Plugs,
  Star,
  Trash,
} from '@phosphor-icons/react'
import { Capacitor } from '@capacitor/core'
import { useState, type FormEvent } from 'react'
import { InlineNote, Modal } from '../../components/ui'
import { cx } from '../../lib/cx'
import { db } from '../../lib/db'
import { useProviders } from '../../lib/hooks'
import { newId } from '../../lib/text'
import type { ProviderProfile } from '../../lib/types'
import { testConnection } from '../../features/ai/client'
import { providerPresets } from '../../features/ai/presets'
import { useSettings } from '../../features/settings/store'

interface Draft {
  id?: string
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

const EMPTY: Draft = {
  name: '',
  baseURL: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  temperature: 0.8,
  jsonMode: true,
  decisionEnabled: false,
  reasoningEffort: '',
  maxOutputTokens: '',
  outputTokenParam: '',
}

export function AiTab() {
  const providers = useProviders()
  const settings = useSettings()
  const nativePlatform = Capacitor.isNativePlatform()
  const presets = providerPresets(nativePlatform)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<ProviderProfile | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [testingDraft, setTestingDraft] = useState(false)
  const [draftTest, setDraftTest] = useState<{ ok: boolean; message: string } | null>(null)
  const [saveError, setSaveError] = useState('')
  const [actionError, setActionError] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const activeId = settings.activeProviderId ?? providers[0]?.id

  function openNew() {
    setDraft({ ...EMPTY })
    setModels([])
    setDraftTest(null)
    setSaveError('')
  }

  function openEdit(provider: ProviderProfile) {
    setDraft({
      id: provider.id,
      name: provider.name,
      baseURL: provider.baseURL,
      apiKey: provider.apiKey,
      model: provider.model,
      temperature: provider.temperature,
      jsonMode: provider.jsonMode,
      decisionEnabled: provider.decisionEnabled === true,
      reasoningEffort: provider.reasoningEffort ?? '',
      maxOutputTokens: provider.maxOutputTokens ? String(provider.maxOutputTokens) : '',
      outputTokenParam: provider.outputTokenParam ?? '',
    })
    setModels(provider.lastTest?.models ?? [])
    setDraftTest(null)
    setSaveError('')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || saving) return
    setSaving(true)
    setSaveError('')
    try {
      const now = Date.now()
      const existing = draft.id ? providers.find((provider) => provider.id === draft.id) : undefined
      const profile: ProviderProfile = {
        id: draft.id ?? newId('prov'),
        name: draft.name.trim() || 'Mein Anbieter',
        baseURL: draft.baseURL.trim(),
        apiKey: draft.apiKey.trim(),
        model: draft.model.trim(),
        temperature: Math.min(1.5, Math.max(0, draft.temperature)),
        jsonMode: draft.jsonMode,
        decisionEnabled: draft.decisionEnabled,
        reasoningEffort: draft.reasoningEffort.trim() || undefined,
        maxOutputTokens:
          draft.maxOutputTokens.trim() && Number(draft.maxOutputTokens) > 0
            ? Math.round(Number(draft.maxOutputTokens))
            : undefined,
        outputTokenParam: draft.outputTokenParam || undefined,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        lastTest: existing?.lastTest,
      }
      await db.providers.put(profile)
      if (!settings.activeProviderId) settings.update({ activeProviderId: profile.id })
      setDraft(null)
    } catch (cause) {
      console.error('Anbieter konnte nicht gespeichert werden.', cause)
      setSaveError(
        cause instanceof Error
          ? `Speichern fehlgeschlagen: ${cause.message}`
          : 'Anbieter konnte nicht gespeichert werden. Bitte erneut versuchen.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function test(provider: ProviderProfile) {
    if (testingId) return
    setTestingId(provider.id)
    setActionError('')
    try {
      const result = await testConnection(provider)
      await db.providers.update(provider.id, {
        lastTest: { ...result, at: Date.now() },
        updatedAt: Date.now(),
      })
    } catch (cause) {
      console.error('Anbietertest konnte nicht gespeichert werden.', cause)
      setActionError('Das Testergebnis konnte nicht gespeichert werden. Bitte erneut versuchen.')
    } finally {
      setTestingId(null)
    }
  }

  async function testDraft() {
    if (!draft || testingDraft) return
    if (!draft.baseURL.trim()) {
      setDraftTest({ ok: false, message: 'Bitte zuerst die Base-URL eintragen.' })
      return
    }
    setTestingDraft(true)
    setDraftTest(null)
    try {
      const profile: ProviderProfile = {
        id: draft.id ?? 'draft',
        name: draft.name.trim() || 'Mein Anbieter',
        baseURL: draft.baseURL.trim(),
        apiKey: draft.apiKey.trim(),
        model: draft.model.trim(),
        temperature: draft.temperature,
        jsonMode: draft.jsonMode,
        decisionEnabled: draft.decisionEnabled,
        reasoningEffort: draft.reasoningEffort.trim() || undefined,
        maxOutputTokens:
          draft.maxOutputTokens.trim() && Number(draft.maxOutputTokens) > 0
            ? Math.round(Number(draft.maxOutputTokens))
            : undefined,
        outputTokenParam: draft.outputTokenParam || undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      const result = await testConnection(profile)
      const list = result.models ?? []
      setModels(list)
      if (list.length > 0) {
        setDraft((current) =>
          current && !list.includes(current.model) ? { ...current, model: list[0] } : current,
        )
      }
      setDraftTest(result)
    } catch (cause) {
      setDraftTest({
        ok: false,
        message: cause instanceof Error ? cause.message : 'Der Verbindungstest ist fehlgeschlagen.',
      })
    } finally {
      setTestingDraft(false)
    }
  }

  async function deleteProvider(provider: ProviderProfile) {
    if (deletingId) return
    setDeletingId(provider.id)
    setActionError('')
    try {
      await db.providers.delete(provider.id)
      if (settings.activeProviderId === provider.id) {
        settings.update({ activeProviderId: undefined })
      }
      setConfirmDelete(null)
    } catch (cause) {
      console.error('Anbieter konnte nicht gelöscht werden.', cause)
      setActionError(
        cause instanceof Error
          ? `Löschen fehlgeschlagen: ${cause.message}`
          : 'Anbieter konnte nicht gelöscht werden. Bitte erneut versuchen.',
      )
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <section className="clay-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">OpenAI-kompatible Anbieter</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
              Vokabelfuchs spricht die OpenAI-Chat-Completions-Schnittstelle. Damit funktionieren OpenAI,
              OpenRouter, Groq, Ollama, LM Studio und viele Gateways. Der Schlüssel bleibt in diesem Browser.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={openNew}>
            <Plus size={18} weight="bold" /> Anbieter hinzufügen
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="chip text-xs"
              title={preset.note}
              onClick={() => {
                const next = { ...EMPTY, ...preset.draft }
                // Same-origin: Caddy (Pi) bzw. der Vite-Proxy (Dev) leitet
                // /opencode an den lokalen OpenCode-Proxy weiter. So funktioniert
                // der Preset auf PC und iPad, ohne Host oder Port zu raten.
                if (preset.useOriginProxy) next.baseURL = `${window.location.origin}/opencode/v1`
                setDraft(next)
              }}
            >
              <Plus size={13} /> {preset.label}
            </button>
          ))}
        </div>
      </section>

      {actionError && (
        <InlineNote tone="danger">{actionError}</InlineNote>
      )}

      {providers.length === 0 ? (
        <InlineNote tone="warning">
          Noch kein Anbieter gespeichert. Ohne KI ist noch kein Seiten-Scan möglich; Vokabeln kannst du
          im Lehrerbereich auch manuell anlegen.
        </InlineNote>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {providers.map((provider) => {
            const isActive = provider.id === activeId
            const busy = testingId === provider.id
            return (
              <article
                key={provider.id}
                className={cx('clay-card space-y-3 p-4', isActive && 'ring-2 ring-primary/30')}
              >
                <div className="flex items-start gap-2">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                    <Plugs size={20} weight="bold" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate font-bold">{provider.name}</h3>
                      {isActive && <span className="badge bg-primary-soft text-primary">Aktiv</span>}
                    </div>
                    <p className="truncate text-xs text-muted">{provider.baseURL}</p>
                    <p className="text-xs text-ink-soft">Modell: {provider.model}</p>
                  </div>
                </div>

                {provider.lastTest ? (
                  <p
                    className={cx(
                      'flex items-start gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium',
                      provider.lastTest.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
                    )}
                  >
                    <CheckCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
                    {provider.lastTest.message}
                  </p>
                ) : (
                  <p className="rounded-xl bg-secondary-soft/60 px-2.5 py-2 text-xs font-medium text-warning">
                    Noch nicht getestet.
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-ghost !min-h-10 !px-3 text-xs"
                    onClick={() => void test(provider)}
                    disabled={busy}
                  >
                    {busy ? <CircleNotch size={16} className="animate-spin" /> : <Flask size={16} />}
                    {busy ? 'Testet …' : 'Testen'}
                  </button>
                  {!isActive && (
                    <button
                      type="button"
                      className="btn-ghost !min-h-10 !px-3 text-xs"
                      onClick={() => settings.update({ activeProviderId: provider.id })}
                    >
                      <Star size={16} /> Aktivieren
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost !min-h-10 !px-3 text-xs"
                    onClick={() => openEdit(provider)}
                  >
                    <PencilSimple size={16} /> Bearbeiten
                  </button>
                  <button
                    type="button"
                    className="btn-ghost !min-h-10 !px-3 text-xs text-danger"
                    onClick={() => setConfirmDelete(provider)}
                  >
                    <Trash size={16} /> Löschen
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div className="clay-soft flex items-start gap-2 p-4 text-xs leading-relaxed text-muted">
        <Plugs size={18} className="mt-0.5 shrink-0 text-primary" />
        <p>
          {nativePlatform
            ? 'Auf dem Smartphone oder Tablet muss die Adresse eines Rechners im selben WLAN stehen (z. B. http://192.168.1.10:11434/v1). „localhost“ würde auf das Gerät selbst zeigen. Die Android-App umgeht CORS nativ und erlaubt HTTP im lokalen Netz.'
            : 'Auf dem iPad muss die Adresse eines Rechners im selben WLAN stehen (z. B. http://192.168.1.10:11434/v1). „localhost“ würde auf das iPad selbst zeigen. Bei Anbietern mit CORS-Sperre (manche Gateways) hilft nur ein Anbieter, der Browser-Anfragen erlaubt.'}
        </p>
      </div>

      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Anbieter bearbeiten' : 'Anbieter hinzufügen'}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>
              Abbrechen
            </button>
            <button type="submit" form="provider-form" className="btn-primary" disabled={saving}>
              {saving ? 'Speichert …' : 'Speichern'}
            </button>
          </div>
        }
      >
        {draft && (
          <form id="provider-form" className="space-y-3" onSubmit={(event) => void save(event)}>
            <label className="block">
              <span className="label">Name</span>
              <input
                className="field"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="z. B. OpenAI"
                required
              />
            </label>
            <label className="block">
              <span className="label">Base-URL</span>
              <input
                className="field font-mono text-sm"
                value={draft.baseURL}
                onChange={(event) => {
                  setDraft({ ...draft, baseURL: event.target.value })
                  setModels([])
                  setDraftTest(null)
                }}
                placeholder="https://api.openai.com/v1"
                required
              />
              <span className="mt-1 block text-xs text-muted">
                Ohne /chat/completions – die App ergänzt den Pfad selbst.
              </span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Modell</span>
                {models.length > 0 ? (
                  <>
                    <select
                      className="field font-mono text-sm"
                      value={draft.model}
                      onChange={(event) => setDraft({ ...draft, model: event.target.value })}
                    >
                      {models.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                      {draft.model && !models.includes(draft.model) && (
                        <option value={draft.model}>{draft.model} (nicht in der Liste)</option>
                      )}
                    </select>
                    <span className="mt-1 block text-xs text-muted">
                      {models.length} Modelle vom Anbieter geladen.
                    </span>
                  </>
                ) : (
                  <>
                    <input
                      className="field font-mono text-sm"
                      value={draft.model}
                      onChange={(event) => setDraft({ ...draft, model: event.target.value })}
                      placeholder="gpt-4o-mini"
                      required
                    />
                    <span className="mt-1 block text-xs text-muted">
                      Verbindung testen, um die Modellliste zu laden.
                    </span>
                  </>
                )}
              </label>
              <label className="block">
                <span className="label">API-Schlüssel</span>
                <input
                  className="field font-mono text-sm"
                  type="password"
                  value={draft.apiKey}
                  onChange={(event) => setDraft({ ...draft, apiKey: event.target.value })}
                  placeholder="sk-…"
                  autoComplete="off"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn-ghost !min-h-10 !px-3 text-xs"
                onClick={() => void testDraft()}
                disabled={testingDraft}
              >
                {testingDraft ? <CircleNotch size={16} className="animate-spin" /> : <Flask size={16} />}
                {testingDraft ? 'Testet …' : 'Verbindung testen'}
              </button>
              <span className="text-xs text-muted">
                Lädt bei Erfolg die Modellliste für das Dropdown.
              </span>
            </div>
            {draftTest && (
              <InlineNote tone={draftTest.ok ? 'success' : 'danger'}>{draftTest.message}</InlineNote>
            )}
            <label className="block">
              <span className="label">Temperatur: {draft.temperature.toFixed(2)}</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={draft.temperature}
                onChange={(event) => setDraft({ ...draft, temperature: Number(event.target.value) })}
                className="w-full accent-[#2563eb]"
              />
              <span className="text-xs text-muted">
                Niedriger = berechenbarer, höher = kreativer. Empfehlung: 0,7–0,9.
              </span>
            </label>
            <label className="block">
              <span className="label">Reasoning-Aufwand</span>
              <select
                className="field text-sm"
                value={draft.reasoningEffort}
                onChange={(event) => setDraft({ ...draft, reasoningEffort: event.target.value })}
              >
                <option value="">Standard (Anbieter entscheidet)</option>
                <option value="none">Aus – Antwort sofort</option>
                <option value="low">Niedrig</option>
                <option value="medium">Mittel</option>
                <option value="high">Hoch</option>
              </select>
              <span className="mt-1 block text-xs text-muted">
                Nur für Reasoning-Modelle. „Aus" verhindert, dass hy4-flash-free sein Token-Budget
                vor der Antwort aufbraucht.
              </span>
            </label>
            <label className="block">
              <span className="label">Maximale Ausgabe-Tokens (optional)</span>
              <input
                type="number"
                min={1024}
                step={1024}
                className="field text-sm"
                placeholder="automatisch"
                value={draft.maxOutputTokens}
                onChange={(event) =>
                  setDraft({ ...draft, maxOutputTokens: event.target.value })
                }
              />
              <span className="mt-1 block text-xs text-muted">
                Leer lässt die App das Budget pro Teilschritt automatisch berechnen. Reasoning-Modelle
                brauchen deutlich mehr, weil Denk-Tokens mitzählen.
              </span>
            </label>
            <label className="block">
              <span className="label">Token-Feld im Request</span>
              <select
                className="field text-sm"
                value={draft.outputTokenParam}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    outputTokenParam: event.target.value as Draft['outputTokenParam'],
                  })
                }
              >
                <option value="">Automatisch (Reasoning → max_completion_tokens)</option>
                <option value="max_tokens">max_tokens</option>
                <option value="max_completion_tokens">max_completion_tokens</option>
              </select>
              <span className="mt-1 block text-xs text-muted">
                Neue Reasoning-Endpunkte erwarten max_completion_tokens; klassische Chat-APIs
                max_tokens. Bei HTTP 400 probiert die App das jeweils andere Feld.
              </span>
            </label>
            <label className="flex items-start gap-2 rounded-2xl border border-border p-3">
              <input
                type="checkbox"
                checked={draft.jsonMode}
                onChange={(event) => setDraft({ ...draft, jsonMode: event.target.checked })}
                className="mt-1 h-4 w-4 accent-[#2563eb]"
              />
              <span>
                <span className="block text-sm font-semibold">JSON-Modus anfordern</span>
                <span className="block text-xs text-muted">
                  response_format: json_object. Manche Anbieter unterstützen das nicht – dann ausschalten.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2 rounded-2xl border border-border p-3">
              <input
                type="checkbox"
                checked={draft.decisionEnabled}
                onChange={(event) => setDraft({ ...draft, decisionEnabled: event.target.checked })}
                className="mt-1 h-4 w-4 accent-[#2563eb]"
              />
              <span>
                <span className="block text-sm font-semibold">Handschrift-Hinweise mit System One</span>
                <span className="block text-xs text-muted">
                  Optional. Der Anbieter muss zusätzlich &lt;baseURL&gt;/systemone unterstützen
                  (z. B. der OpenCode-Proxy). Für Scan und Tastaturübung nicht nötig.
                </span>
              </span>
            </label>
            {saveError && <InlineNote tone="danger">{saveError}</InlineNote>}
          </form>
        )}
      </Modal>

      <Modal
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Anbieter löschen?"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setConfirmDelete(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn-primary !bg-danger"
              onClick={() => confirmDelete && void deleteProvider(confirmDelete)}
              disabled={deletingId !== null}
            >
              {deletingId ? 'Löscht …' : 'Löschen'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-ink-soft">
          „{confirmDelete?.name}“ und der gespeicherte Schlüssel werden von diesem Gerät entfernt.
        </p>
      </Modal>
    </div>
  )
}
