// Push notifications through Firebase Cloud Messaging (FCM).
//
// Turned on by either:
// - FIREBASE_SERVICE_ACCOUNT: the whole service-account JSON from Firebase console →
//   Project settings → Service accounts → "Generate new private key", or
// - GOOGLE_APPLICATION_CREDENTIALS: the path to that JSON file.
// Without either, sendPush() does nothing, so the rest of the app works the same.
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'

// Must match the channel the app creates in src/native.ts.
const ANDROID_CHANNEL_ID = 'squadup'

// FCM says these tokens will never work again (app uninstalled, data cleared…).
const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
])

function loadMessaging() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim()
  if (!raw && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    try {
      const app = initializeApp({ credential: applicationDefault() }, 'squadup-push')
      console.info('Push enabled (Firebase Cloud Messaging, GOOGLE_APPLICATION_CREDENTIALS)')
      return getMessaging(app)
    } catch (e) {
      console.error('Push disabled: GOOGLE_APPLICATION_CREDENTIALS is invalid:', e.message)
      return null
    }
  }
  if (!raw) {
    console.info('Push disabled: FIREBASE_SERVICE_ACCOUNT is not set')
    return null
  }
  try {
    // Accept the JSON as is, or base64-encoded (handy for hosts that mangle newlines).
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
    const app = initializeApp({ credential: cert(JSON.parse(json)) }, 'squadup-push')
    console.info('Push enabled (Firebase Cloud Messaging)')
    return getMessaging(app)
  } catch (e) {
    console.error('Push disabled: FIREBASE_SERVICE_ACCOUNT is invalid:', e.message)
    return null
  }
}

const messaging = loadMessaging()

export const pushEnabled = messaging !== null

/**
 * Send a notification to every device of the given users.
 * `route` is the in-app page to open when the notification is tapped, e.g. "/profile".
 * Never throws: a failed notification must not fail the request that caused it.
 */
export async function sendPush(prisma, userIds, { title, body, route = '/' }) {
  if (!messaging) return
  const ids = [...new Set(userIds.filter(Boolean))]
  if (!ids.length) return

  try {
    const rows = await prisma.pushToken.findMany({ where: { userId: { in: ids } } })
    if (!rows.length) return
    const tokens = rows.map((r) => r.token)

    const res = await messaging.sendEachForMulticast({
      tokens,
      notification: { title, body },
      data: { route },
      android: {
        priority: 'high',
        notification: { channelId: ANDROID_CHANNEL_ID },
      },
    })

    const dead = res.responses
      .map((r, i) => (!r.success && DEAD_TOKEN_CODES.has(r.error?.code) ? tokens[i] : null))
      .filter(Boolean)
    if (dead.length) {
      await prisma.pushToken.deleteMany({ where: { token: { in: dead } } })
    }
    if (res.failureCount > dead.length) {
      console.warn(`Push: ${res.failureCount - dead.length} of ${tokens.length} failed`)
    }
  } catch (e) {
    console.error('Push send failed:', e.message)
  }
}
