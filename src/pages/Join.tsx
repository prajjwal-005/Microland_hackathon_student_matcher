import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Camera, ImageUp, KeyRound, QrCode } from 'lucide-react'
import { api } from '../api.ts'
import { extractJoinCode, isNative, scanQR, scanQRFromFile } from '../native.ts'
import { PageHeader } from '../components/ui.tsx'

export default function Join() {
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function join(raw: string) {
    const clean = extractJoinCode(raw)
    if (!clean) return
    setErr('')
    setBusy(true)
    try {
      const p = await api.join(clean)
      nav(`/project/${p.id}`)
    } catch (error) {
      setErr((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function scan() {
    setErr('')
    try {
      const c = await scanQR()
      if (c) await join(c)
    } catch (error) {
      setErr((error as Error).message)
    }
  }

  async function onPickImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setErr('')
    setBusy(true)
    try {
      const raw = await scanQRFromFile(file)
      if (raw) {
        const clean = extractJoinCode(raw)
        setCode(clean)
        await join(clean)
      }
    } catch (error) {
      setErr((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Join a Team" subtitle="Scan a teammate's QR, upload a QR image, or enter their invite code" />

      <article className="card center" style={{ padding: '24px 16px' }}>
        <div className="empty-icon" style={{ margin: '0 auto' }}><QrCode size={24} /></div>
        <h3>{isNative ? 'Scan project QR code' : 'Quick join with QR or invite code'}</h3>
        <p className="muted">Use your camera or pick a downloaded SquadUp QR PNG to join someone else's squad.</p>
        <div className="chips" style={{ justifyContent: 'center', width: '100%' }}>
          <button type="button" className="btn" onClick={() => void scan()} disabled={busy}>
            <Camera size={18} /> {isNative ? 'Open QR scanner' : 'Enter code prompt'}
          </button>
          <button type="button" className="btn soft" onClick={() => fileRef.current?.click()} disabled={busy}>
            <ImageUp size={18} /> Upload QR image
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onPickImage(e)} />
      </article>

      <form className="card" onSubmit={(e) => { e.preventDefault(); void join(code) }}>
        <div className="field">
          <label className="field-label" htmlFor="join-code">Or enter invite code</label>
          <div className="input-wrap">
            <span className="input-icon"><KeyRound size={17} /></span>
            <input
              id="join-code"
              name="code"
              className="has-icon"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="e.g. ogZ91ulW"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
        </div>
        <button className="btn ghost full" type="submit" disabled={busy || !code.trim()}>
          {busy ? 'Joining...' : 'Join project'}
        </button>
      </form>

      {err && <div className="error-banner" role="alert"><AlertCircle size={16} />{err}</div>}
    </>
  )
}
