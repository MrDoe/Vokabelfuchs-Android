import { App } from '@capacitor/app'
import { parseRoute } from './router'

/**
 * Android hardware back: return to the practice tab from anywhere else, and
 * leave the app from the practice tab. Hash routing gives us the current view.
 */
export async function initNativeShell(): Promise<void> {
  await App.addListener('backButton', () => {
    const route = parseRoute(window.location.hash)
    if (route.name !== 'vocab') {
      window.location.hash = '#/'
      return
    }
    void App.exitApp()
  })
}
