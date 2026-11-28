import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, QrCode, Users } from 'lucide-react'
import { api } from '../api.ts'
import type { MatchItem, ProjectSummary } from '../types.ts'
import { QrCard } from '../components/QrCard.tsx'
import { Avatar, EmptyState, MatchMeter, PageHeader, SkeletonList } from '../components/ui.tsx'

export default function ProjectPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [p, setP] = useState<ProjectSummary | null>(null)
  const [matches, setMatches] = useState<MatchItem[]>([])
  const [err, setErr] = useState('')

  useEffect(() => {
    let active = true
    api.project(id)
      .then((proj) => { if (active) setP(proj) })
      .catch((error: Error) => { if (active) setErr(error.message) })
    api.matches(id)
      .then((m) => { if (active) setMatches(m) })
      .catch(() => {})
    return () => { active = false }
  }, [id])

  if (err) {
    return (
      <>
        <PageHeader title="Project" right={<button type="button" className="btn ghost small" onClick={() => nav(-1)}><ArrowLeft size={16} /> Back</button>} />
        <div className="error-banner" role="alert"><AlertCircle size={16} />{err}</div>
      </>
    )
  }

  if (!p) return <><PageHeader title="Project" /><SkeletonList count={3} /></>

  return (
    <>
      <PageHeader
        title={p.title}
        subtitle={`Led by ${p.owner.name}`}
        right={
          <button type="button" className="btn ghost small" onClick={() => nav(-1)}>
            <ArrowLeft size={16} /> Back
          </button>
        }
      />

      <article className="card">
        <p>{p.description || 'No description provided yet.'}</p>
        {p.needed_skills.length > 0 && (
          <div className="chips">
            {p.needed_skills.map((s) => <span key={s} className="badge primary">{s}</span>)}
          </div>
        )}
      </article>

      {p.join_code ? (
        <QrCard
          title="Invite teammates"
          subtitle="Scan in the Join tab or download this QR card to share"
          value={p.join_code}
          codeLabel={`Invite Code: ${p.join_code}`}
          copyValue={p.join_code}
          filename={`squadup-${p.title}-qr.png`}
          footer={`Join "${p.title}" · Code ${p.join_code}`}
        />
      ) : (
        <article className="card">
          <div className="row">
            <div>
              <h3>Want to join this team?</h3>
              <p className="muted">Scan a teammate's downloaded QR or enter their invite code.</p>
            </div>
            <Link to="/join" className="btn soft small">
              <QrCode size={15} /> Join
            </Link>
          </div>
        </article>
      )}

      <div className="section-head">
        <span className="section-label">Team ({p.members?.length ?? 0})</span>
      </div>
      {(p.members || []).map((m) => (
        <article key={m.id} className="card">
          <div className="row-start">
            <Avatar name={m.name} size={38} />
            <div style={{ minWidth: 0 }}>
              <h3>{m.name}</h3>
              <p className="muted">{m.skills.join(' · ') || 'No skills listed'}</p>
            </div>
          </div>
        </article>
      ))}

      <div className="section-head">
        <span className="section-label">Suggested matches</span>
      </div>
      {matches.map((m) => (
        <article key={m.user.id} className="card">
          <div className="row">
            <div className="row-start">
              <Avatar name={m.user.name} size={38} />
              <div>
                <h3>{m.user.name}</h3>
                <span className="muted">{m.user.availability || 'Flexible'}</span>
              </div>
            </div>
            <MatchMeter score={m.score} />
          </div>
          <p className="muted">{m.why}</p>
        </article>
      ))}
      {!matches.length && <EmptyState icon={Users} title="No matches yet" hint="New builders with matching skills will appear here." />}
    </>
  )
}
