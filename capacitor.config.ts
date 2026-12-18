import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'de.vokabelfuchs.app',
  appName: 'Vokabelfuchs',
  webDir: 'dist',
  backgroundColor: '#eff6ff',
  server: {
    // LAN providers such as Ollama and LM Studio use plain http:// addresses.
    cleartext: true,
  },
  plugins: {
    // Use the native HTTP stack on Android. This bypasses browser CORS, so
    // providers like NVIDIA NIM work without the Node proxy used by the PWA.
    CapacitorHttp: {
      enabled: true,
    },
    SystemBars: {
      // The app UI is always light, even when Android itself is in dark mode.
      style: 'LIGHT',
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
}

export default config
