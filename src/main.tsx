import '@fontsource/baloo-2/latin-400.css'
import '@fontsource/baloo-2/latin-500.css'
import '@fontsource/baloo-2/latin-600.css'
import '@fontsource/baloo-2/latin-700.css'
import '@fontsource/baloo-2/latin-800.css'
import './index.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { Capacitor } from '@capacitor/core'
import { App } from './App'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { migrateOpenCodeProviders } from './features/ai/opencode'

if (Capacitor.isNativePlatform()) {
  // The native shell has no service worker; wire up the Android back button.
  void import('./lib/native')
    .then(({ initNativeShell }) => initNativeShell())
    .catch((error: unknown) => {
      console.error('Nativer App-Start konnte nicht initialisiert werden.', error)
    })
} else {
  registerSW({ immediate: true })
}

const container = document.getElementById('root')
if (!container) throw new Error('Root-Element #root fehlt in index.html.')

let startupWarning: string | undefined
void migrateOpenCodeProviders()
  .catch((error: unknown) => {
    console.error('Lokale Anbieter konnten nicht aktualisiert werden.', error)
    startupWarning =
      'Die gespeicherten KI-Anbieter konnten nicht aktualisiert werden. Die App funktioniert weiter; prüfe die Einstellungen im Lehrerbereich.'
  })
  .finally(() => {
    createRoot(container).render(
      <StrictMode>
        <AppErrorBoundary>
          <App startupWarning={startupWarning} />
        </AppErrorBoundary>
      </StrictMode>,
    )
  })
