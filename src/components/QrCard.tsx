import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeCanvas } from 'qrcode.react'
import { Check, Copy, Download, ExternalLink } from 'lucide-react'
import { isNative } from '../native.ts'

function buildDownloadCard(source: HTMLCanvasElement, title: string, codeLabel: string, footer: string): Promise<Blob> {
  const w = 560
  const h = 680
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')
  if (!ctx) return Promise.reject(new Error('Canvas unavailable'))

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 4
  ctx.strokeRect(16, 16, w - 32, h - 32)

  ctx.fillStyle = '#4f46e5'
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('SQUADUP', w / 2, 68)

  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif'
  ctx.fillText(title.slice(0, 34), w / 2, 108)

  const qrSize = 380
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(source, (w - qrSize) / 2, 136, qrSize, qrSize)

  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif'
  ctx.fillText(codeLabel.slice(0, 40), w / 2, 566)

  ctx.fillStyle = '#64748b'
  ctx.font = '18px system-ui, -apple-system, sans-serif'
  ctx.fillText(footer.slice(0, 48), w / 2, 608)

  return new Promise((resolve, reject) => {
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not generate PNG'))), 'image/png')
  })
}

export interface QrCardProps {
  title: string
  subtitle?: string
  value: string
  codeLabel?: string
  copyValue?: string
  filename: string
  footer?: string
  visitTo?: string
  visitLabel?: string
  size?: number
}

/** Shared QR code card with high-contrast rendering, PNG download/share, copy, and visit action. */
export function QrCard({
  title,
  subtitle,
  value,
  codeLabel,
  copyValue,
  filename,
  footer = 'Scan in SquadUp -> Join tab',
  visitTo,
  visitLabel = 'Visit team',
  size = 164,
}: QrCardProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const [dlErr, setDlErr] = useState('')

  const copy = async () => {
    if (!copyValue) return
    try {
      await navigator.clipboard?.writeText(copyValue)
    } catch {
      // ignore clipboard restrictions
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const download = async () => {
    const canvas = wrapRef.current?.querySelector('canvas')
    if (!canvas) return
    setDlErr('')
    try {
      const blob = await buildDownloadCard(canvas, title, codeLabel || title, footer)
      const safeName = filename.replace(/[^a-z0-9._-]+/gi, '-').toLowerCase()
      const file = new File([blob], safeName, { type: 'image/png' })
      if (isNative && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title, text: footer })
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = safeName
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setDownloaded(true)
      setTimeout(() => setDownloaded(false), 2000)
    } catch (error) {
      if ((error as { name?: string }).name === 'AbortError') return
      setDlErr((error as Error).message || 'Could not export QR image')
    }
  }

  return (
    <article className="card center">
      <h3>{title}</h3>
      {subtitle && <p className="muted">{subtitle}</p>}
      <div className="qr-box" ref={wrapRef}>
        <QRCodeCanvas value={value} size={size} marginSize={2} bgColor="#ffffff" fgColor="#0f172a" level="M" />
      </div>
      <div className="chips" style={{ justifyContent: 'center' }}>
        <button type="button" className="btn small" onClick={() => void download()}>
          {downloaded ? <><Check size={15} /> Saved PNG</> : <><Download size={15} /> Download QR</>}
        </button>
        {copyValue && (
          <button type="button" className="btn soft small" onClick={() => void copy()}>
            {copied ? <><Check size={15} /> Copied {copyValue}</> : <><Copy size={15} /> Code: {copyValue}</>}
          </button>
        )}
        {visitTo && (
          <Link to={visitTo} className="btn ghost small">
            <ExternalLink size={15} /> {visitLabel}
          </Link>
        )}
      </div>
      {dlErr && <p className="muted">{dlErr}</p>}
    </article>
  )
}
