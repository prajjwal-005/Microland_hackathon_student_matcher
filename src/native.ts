import { Capacitor } from '@capacitor/core'

declare global {
  interface Window {
    SquadUpNative?: {
      isPushReady?: () => boolean
    }
    BarcodeDetector?: new (options?: { formats?: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>
    }
  }
}

export const isNative = Capacitor.isNativePlatform()

export interface BiometricResult {
  ok: boolean
  error?: string
}

export async function biometricUnlock(): Promise<BiometricResult> {
  if (!isNative) return { ok: true }
  try {
    const { BiometricAuth, AndroidBiometryStrength } = await import('@aparajita/capacitor-biometric-auth')
    const info = await BiometricAuth.checkBiometry()
    if (!info.isAvailable && !info.deviceIsSecure) return { ok: true }

    const strength = info.strongBiometryIsAvailable
      ? AndroidBiometryStrength.strong
      : AndroidBiometryStrength.weak

    try {
      await BiometricAuth.authenticate({
        reason: 'Unlock SquadUp',
        allowDeviceCredential: true,
        androidTitle: 'SquadUp',
        androidBiometryStrength: strength,
      })
      return { ok: true }
    } catch (firstErr) {
      const code = (firstErr as { code?: string }).code || ''
      if (code === 'userCancel' || code === 'authenticationFailed') {
        return { ok: false, error: (firstErr as Error).message || 'Authentication cancelled' }
      }
      // ColorOS / Realme UI sometimes rejects BIOMETRIC_WEAK | DEVICE_CREDENTIAL; retry pure biometry
      if (info.isAvailable) {
        await BiometricAuth.authenticate({
          reason: 'Unlock SquadUp',
          allowDeviceCredential: false,
          cancelTitle: 'Cancel',
          androidTitle: 'SquadUp',
          androidBiometryStrength: strength,
        })
        return { ok: true }
      }
      throw firstErr
    }
  } catch (e) {
    return { ok: false, error: (e as Error).message || 'Biometric unlock failed' }
  }
}

/** Extract a raw SquadUp project join code from plain text, URLs, or JSON QR payloads. */
export function extractJoinCode(raw: string): string {
  const clean = raw.trim()
  if (!clean) return ''
  try {
    const parsed = JSON.parse(clean) as { join_code?: string; code?: string }
    if (parsed.join_code) return String(parsed.join_code).trim()
    if (parsed.code) return String(parsed.code).trim()
  } catch {
    // not JSON
  }
  if (clean.includes('?')) {
    const match = clean.match(/[?&]code=([^&#\s]+)/i)
    if (match?.[1]) return decodeURIComponent(match[1]).trim()
  }
  const schemeMatch = clean.match(/^squadup:\/\/join\/([^\s/?#]+)/i)
  if (schemeMatch?.[1]) return decodeURIComponent(schemeMatch[1]).trim()
  return clean
}

export async function scanQR(): Promise<string | null> {
  if (!isNative) return window.prompt('Enter join code (QR scanning works in the mobile app):')
  const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning')
  const perm = await BarcodeScanner.requestPermissions()
  if (perm.camera !== 'granted' && perm.camera !== 'limited') throw new Error('Camera permission denied')
  const { barcodes } = await BarcodeScanner.scan()
  return barcodes[0]?.rawValue ?? null
}

/** Decode a QR code from a user-selected/downloaded image file via WebView/browser BarcodeDetector. */
export async function scanQRFromFile(file: File): Promise<string | null> {
  if (typeof window !== 'undefined' && window.BarcodeDetector) {
    const bitmap = await createImageBitmap(file)
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      const hits = await detector.detect(bitmap)
      const value = hits[0]?.rawValue?.trim()
      if (value) return value
      throw new Error('No QR code found in the selected image.')
    } finally {
      bitmap.close?.()
    }
  }
  if (!isNative) {
    try {
      const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
      const { barcodes } = await BarcodeScanner.readBarcodesFromImage({
        blob: file,
        formats: [BarcodeFormat.QrCode],
      })
      const value = barcodes[0]?.rawValue?.trim()
      if (value) return value
    } catch {
      // fall through to clear unsupported message
    }
  }
  throw new Error('Image QR scanning is unsupported on this browser; type the invite code printed below the QR.')
}

export async function registerPush(onToken: (token: string) => void): Promise<void> {
  if (!isNative) return
  if (window.SquadUpNative?.isPushReady?.() !== true) {
    console.info('Push skipped: google-services.json not configured')
    return
  }
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications')
    const perm = await PushNotifications.requestPermissions()
    if (perm.receive !== 'granted') return
    await PushNotifications.addListener('registration', (t) => onToken(t.value))
    await PushNotifications.register()
  } catch (e) {
    console.warn('Push setup skipped:', e)
  }
}
