import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { backupFilename, downloadBackup, serializeBackup, type VokabelfuchsBackup } from './backup'

export type BackupExportResult = 'download' | 'share' | 'cancelled'

/**
 * Web downloads the backup JSON; the native app writes it to its cache and
 * opens the Android share sheet (save to Files/Drive, send to another app),
 * because WebView does not download blob: URLs through `<a download>`.
 */
export async function exportBackupFile(backup: VokabelfuchsBackup): Promise<BackupExportResult> {
  if (!Capacitor.isNativePlatform()) {
    downloadBackup(backup)
    return 'download'
  }

  const filename = backupFilename(new Date(backup.exportedAt))
  const file = await Filesystem.writeFile({
    path: filename,
    data: serializeBackup(backup),
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  })

  try {
    await Share.share({
      title: filename,
      url: file.uri,
      dialogTitle: 'Sicherung speichern oder teilen',
    })
    return 'share'
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return 'cancelled'
    throw error
  }
}
