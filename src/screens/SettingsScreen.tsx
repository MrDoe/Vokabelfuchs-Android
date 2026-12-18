import { DownloadSimple, GearSix, Trash, UploadSimple, WarningCircle } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { PinGate } from '../components/PinGate'
import { isTeacherUnlocked } from '../features/settings/session'
import {
  createBackup,
  readBackupFile,
  restoreBackup,
  type VokabelfuchsBackup,
} from '../features/backup/backup'
import { exportBackupFile } from '../features/backup/exportBackup'
import { InlineNote, Modal, Segmented } from '../components/ui'
import { clearLearningData } from '../lib/db'
import { useSettings } from '../features/settings/store'

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-bold">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-primary' : 'bg-border'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  )
}

export function SettingsScreen() {
  const settings = useSettings()

  const [pinCurrent, setPinCurrent] = useState('')
  const [pinNext, setPinNext] = useState('')
  const [pinRepeat, setPinRepeat] = useState('')
  const [pinMessage, setPinMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [cleared, setCleared] = useState(false)
  const [clearError, setClearError] = useState('')
  const [clearing, setClearing] = useState(false)
  const [unlocked, setUnlocked] = useState(isTeacherUnlocked)
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupMessage, setBackupMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  )
  const [pendingRestore, setPendingRestore] = useState<VokabelfuchsBackup | null>(null)
  const restoreInputRef = useRef<HTMLInputElement | null>(null)

  function changePin() {
    if (pinCurrent !== settings.pin) {
      setPinMessage({ ok: false, text: 'Die aktuelle PIN ist nicht korrekt.' })
      return
    }
    if (pinNext.trim().length < 4) {
      setPinMessage({ ok: false, text: 'Die neue PIN braucht mindestens 4 Zeichen.' })
      return
    }
    if (pinNext !== pinRepeat) {
      setPinMessage({ ok: false, text: 'Die neue PIN wurde nicht gleich eingegeben.' })
      return
    }
    settings.update({ pin: pinNext })
    setPinCurrent('')
    setPinNext('')
    setPinRepeat('')
    setPinMessage({ ok: true, text: 'PIN gespeichert.' })
  }

  async function clearData() {
    if (clearing) return
    setClearing(true)
    setClearError('')
    try {
      await clearLearningData()
      setConfirmClear(false)
      setCleared(true)
      setBackupMessage(null)
    } catch (cause) {
      console.error('Lerndaten konnten nicht gelöscht werden.', cause)
      setClearError(
        cause instanceof Error
          ? `Löschen fehlgeschlagen: ${cause.message}`
          : 'Löschen fehlgeschlagen. Bitte erneut versuchen.',
      )
    } finally {
      setClearing(false)
    }
  }

  async function exportBackup() {
    if (backupBusy) return
    setBackupBusy(true)
    setBackupMessage(null)
    try {
      const backup = await createBackup()
      const result = await exportBackupFile(backup)
      if (result === 'cancelled') return
      setBackupMessage({
        tone: 'success',
        text:
          result === 'share'
            ? `Sicherung mit ${backup.vocab.length} Vokabeln und ${backup.answers.length} Antworten wurde zum Speichern oder Teilen bereitgestellt.`
            : `Sicherung mit ${backup.vocab.length} Vokabeln und ${backup.answers.length} Antworten wurde heruntergeladen.`,
      })
    } catch (cause) {
      console.error('Sicherung konnte nicht erstellt werden.', cause)
      setBackupMessage({
        tone: 'danger',
        text:
          cause instanceof Error
            ? `Export fehlgeschlagen: ${cause.message}`
            : 'Export fehlgeschlagen. Bitte erneut versuchen.',
      })
    } finally {
      setBackupBusy(false)
    }
  }

  async function chooseBackupFile(file: File | undefined) {
    if (!file || backupBusy) return
    setBackupBusy(true)
    setBackupMessage(null)
    try {
      const backup = await readBackupFile(file)
      setPendingRestore(backup)
    } catch (cause) {
      setBackupMessage({
        tone: 'danger',
        text: cause instanceof Error ? cause.message : 'Die Sicherungsdatei konnte nicht gelesen werden.',
      })
    } finally {
      setBackupBusy(false)
      if (restoreInputRef.current) restoreInputRef.current.value = ''
    }
  }

  async function confirmRestore() {
    if (!pendingRestore || backupBusy) return
    setBackupBusy(true)
    setBackupMessage(null)
    try {
      await restoreBackup(pendingRestore)
      const count = pendingRestore.vocab.length
      const answerCount = pendingRestore.answers.length
      setPendingRestore(null)
      setCleared(false)
      setBackupMessage({
        tone: 'success',
        text: `Sicherung wiederhergestellt: ${count} Vokabeln und ${answerCount} Antworten.`,
      })
    } catch (cause) {
      console.error('Sicherung konnte nicht wiederhergestellt werden.', cause)
      setPendingRestore(null)
      setBackupMessage({
        tone: 'danger',
        text:
          cause instanceof Error
            ? `Wiederherstellen fehlgeschlagen: ${cause.message}`
            : 'Wiederherstellen fehlgeschlagen. Die bisherigen Daten bleiben erhalten.',
      })
    } finally {
      setBackupBusy(false)
    }
  }

  if (!unlocked) {
    return (
      <PinGate
        title="Einstellungen"
        description="Dieser Bereich ist für Lehrkräfte und Eltern gedacht. Mit der PIN öffnest du Darstellung und Datenverwaltung."
        submitLabel="Einstellungen öffnen"
        hint="Standard-PIN: 1234"
        icon={<GearSix size={32} weight="fill" />}
        onUnlock={() => setUnlocked(true)}
      />
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Für Eltern und Lehrkräfte</p>
        <h1 className="mt-1 text-3xl font-extrabold">Einstellungen</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Einstellungen werden nur lokal auf diesem Gerät gespeichert. Es gibt keinen Server und keine Cloud.
        </p>
      </header>

      <section className="clay-card divide-y divide-border px-5 py-2">
        <h2 className="py-3 text-lg font-bold">Darstellung</h2>
        <div className="py-3">
          <p className="mb-2 text-sm font-bold">Schriftgröße</p>
          <Segmented
            label="Schriftgröße"
            value={String(settings.fontScale)}
            options={[
              { value: '1', label: 'Normal' },
              { value: '1.1', label: 'Groß' },
              { value: '1.2', label: 'Sehr groß' },
            ]}
            onChange={(value) => settings.update({ fontScale: Number(value) })}
          />
        </div>
        <Toggle
          checked={settings.reducedMotion}
          onChange={(value) => settings.update({ reducedMotion: value })}
          label="Bewegungen reduzieren"
          description="Schaltet Animationen und Übergänge weitgehend ab."
        />
      </section>

      <section className="clay-card divide-y divide-border px-5 py-2">
        <h2 className="py-3 text-lg font-bold">Lehrerbereich</h2>
        <div className="space-y-3 py-3">
          <p className="text-xs leading-relaxed text-muted">
            Die PIN schützt den Lehrerbereich vor versehentlichem Öffnen. Sie ist kein sicherer Schutz
            gegen technisch versierte Kinder. Standard-PIN: 1234.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="label">Aktuelle PIN</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinCurrent}
                onChange={(event) => setPinCurrent(event.target.value)}
                className="field"
                autoComplete="current-password"
              />
            </label>
            <label className="block">
              <span className="label">Neue PIN</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinNext}
                onChange={(event) => setPinNext(event.target.value)}
                className="field"
                autoComplete="new-password"
              />
            </label>
            <label className="block">
              <span className="label">Neue PIN wiederholen</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinRepeat}
                onChange={(event) => setPinRepeat(event.target.value)}
                className="field"
                autoComplete="new-password"
              />
            </label>
          </div>
          <button type="button" className="btn-primary" onClick={changePin}>
            PIN ändern
          </button>
          {pinMessage && <InlineNote tone={pinMessage.ok ? 'success' : 'danger'}>{pinMessage.text}</InlineNote>}
        </div>
      </section>

      <section className="clay-card space-y-3 px-5 py-4">
        <h2 className="text-lg font-bold">Daten</h2>
        <p className="text-sm text-ink-soft">
          Vokabeln, getippte Antworten und Handschrift liegen in der lokalen Datenbank auf diesem
          Gerät. Beim Löschen der App- bzw. Websitedaten verschwinden sie ebenfalls.
        </p>
        <p className="text-xs leading-relaxed text-muted">
          Eine Sicherung enthält Vokabeln, Lernfortschritt und Antworten. KI-Schlüssel, PIN und
          Darstellungseinstellungen werden nicht exportiert.
        </p>
        {cleared && <InlineNote tone="success">Alle Vokabeln und Antworten wurden gelöscht.</InlineNote>}
        {clearError && <InlineNote tone="danger">{clearError}</InlineNote>}
        {backupMessage && <InlineNote tone={backupMessage.tone}>{backupMessage.text}</InlineNote>}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void exportBackup()}
            disabled={backupBusy || clearing}
          >
            <DownloadSimple size={18} /> {backupBusy ? 'Bitte warten …' : 'Sicherung exportieren'}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => restoreInputRef.current?.click()}
            disabled={backupBusy || clearing}
          >
            <UploadSimple size={18} /> Sicherung importieren
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Sicherungsdatei auswählen"
            onChange={(event) => void chooseBackupFile(event.target.files?.[0])}
          />
          <button
            type="button"
            className="btn-ghost text-danger"
            onClick={() => setConfirmClear(true)}
            disabled={clearing || backupBusy}
          >
            <Trash size={18} /> Lerndaten löschen
          </button>
        </div>
      </section>

      <section className="clay-card space-y-2 px-5 py-4">
        <h2 className="text-lg font-bold">Über Vokabelfuchs</h2>
        <p className="text-sm leading-relaxed text-ink-soft">
          Vokabelfuchs ist eine eigenständige, offline-fähige Vokabeltrainer-App: Buchseite fotografieren,
          Vokabeln per Vision-KI lesen oder manuell anlegen und die englische Übersetzung mit Tastatur,
          Stift oder Finger schreiben.
        </p>
        <p className="text-xs text-muted">Version 0.1.0 · keine Cloud · keine Werbung</p>
        <div className="flex items-start gap-2 rounded-2xl bg-secondary-soft/60 p-3 text-xs text-warning">
          <WarningCircle size={18} className="mt-0.5 shrink-0" weight="fill" />
          <p>
            KI-Schlüssel werden nur lokal gespeichert und ausschließlich an den von dir konfigurierten
            Anbieter gesendet. Verwende nach Möglichkeit einen Schlüssel mit Ausgabenlimit.
          </p>
        </div>
      </section>

      <Modal
        open={pendingRestore !== null}
        onClose={() => {
          if (!backupBusy) setPendingRestore(null)
        }}
        title="Sicherung wiederherstellen?"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setPendingRestore(null)}
              disabled={backupBusy}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="btn-primary !bg-danger"
              onClick={() => void confirmRestore()}
              disabled={backupBusy}
            >
              {backupBusy ? 'Stellt wieder her …' : 'Ersetzen und wiederherstellen'}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          Die aktuelle Lernliste wird durch die Sicherung mit{' '}
          <strong>{pendingRestore?.vocab.length ?? 0} Vokabeln</strong> und{' '}
          <strong>{pendingRestore?.answers.length ?? 0} Antworten</strong> ersetzt. KI-Einstellungen,
          PIN und Darstellung bleiben erhalten.
        </p>
      </Modal>

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Lerndaten wirklich löschen?"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setConfirmClear(false)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn-primary !bg-danger"
              onClick={() => void clearData()}
              disabled={clearing}
            >
              {clearing ? 'Löscht …' : 'Endgültig löschen'}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          Gelöscht werden alle Vokabeln, getippten Antworten und Handschrift. Die KI-Einstellungen
          und die PIN bleiben erhalten.
        </p>
      </Modal>
    </div>
  )
}
