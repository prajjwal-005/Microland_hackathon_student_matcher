import { Capacitor } from '@capacitor/core'

declare global {
  interface Window {
    SquadUpNative?: {
      isPushReady?: () => boolean
    }
  }
}

export const isNative = Capacitor.isNativePlatform()

export async function scanQR(): Promise<string | null> {
  if (!isNative) return window.prompt('Enter join code (QR scanning works in the mobile app):')
  const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning')
  const perm = await BarcodeScanner.requestPermissions()
  if (perm.camera !== 'granted' && perm.camera !== 'limited') throw new Error('Camera permission denied')
  const { barcodes } = await BarcodeScanner.scan()
  return barcodes[0]?.rawValue ?? null
}

// Must match ANDROID_CHANNEL_ID in backend/src/push.js.
const PUSH_CHANNEL_ID = 'squadup'

/** Fired on window when a notification arrives while the app is open. */
export const PUSH_RECEIVED_EVENT = 'push-received'
export interface PushMessage {
  title: string
  body: string
  route: string
}

let pushListenersAdded = false
let currentPushToken: string | null = null

/** This device's FCM token, once registered. */
export const getPushToken = (): string | null => currentPushToken

// Only follow in-app routes like "/project/123", never arbitrary URLs.
const safeRoute = (route: unknown): string =>
  typeof route === 'string' && route.startsWith('/') && !route.startsWith('//') ? route : '/'

export async function registerPush(onToken: (token: string) => void): Promise<void> {
  if (!isNative) return
  if (window.SquadUpNative?.isPushReady?.() !== true) {
    console.info('Push skipped: google-services.json not configured')
    return
  }
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications')

    let perm = await PushNotifications.checkPermissions()
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await PushNotifications.requestPermissions()
    }
    if (perm.receive !== 'granted') return

    if (!pushListenersAdded) {
      pushListenersAdded = true
      // Importance 4 (high) shows a heads-up banner, not just an icon in the status bar.
      await PushNotifications.createChannel({
        id: PUSH_CHANNEL_ID,
        name: 'Team updates',
        description: 'Invites, new teammates and join requests',
        importance: 4,
        visibility: 1,
      })
      await PushNotifications.addListener('registration', (t) => {
        currentPushToken = t.value
        onToken(t.value)
      })
      await PushNotifications.addListener('registrationError', (e) => {
        console.warn('Push registration failed:', e.error)
      })
      // Android doesn't show a notification while the app is open, so the app shows its own.
      await PushNotifications.addListener('pushNotificationReceived', (n) => {
        const detail: PushMessage = {
          title: n.title || 'SquadUp',
          body: n.body || '',
          route: safeRoute(n.data?.route),
        }
        window.dispatchEvent(new CustomEvent(PUSH_RECEIVED_EVENT, { detail }))
      })
      // Tapping a notification opens the page it is about (the app uses HashRouter).
      await PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
        window.location.hash = '#' + safeRoute(a.notification.data?.route)
      })
    }
    await PushNotifications.register()
  } catch (e) {
    console.warn('Push setup skipped:', e)
  }
}
