import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Compass, QrCode, Users } from 'lucide-react'
import { api } from '../api.ts'
import type { ProjectSummary, UserProfile } from '../types.ts'
import { QrCard } from '../components/QrCard.tsx'
import { EmptyState, PageHeader, SkeletonList } from '../components/ui.tsx'

export default function QrHub() {
  const nav = useNavigate()
  const [me, setMe] = useState<UserProfile | null>(null)
  const [myTeams, setMyTeams] = useState<ProjectSummary[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([api.me(), api.projects()])
      .then(([user, projects]) => {
        if (!active) return
        setMe(user)
        const teams = projects.filter((p) => p.is_member && p.join_code)
        setMyTeams(teams)
        if (teams[0]) setSelectedId(teams[0].id)
      })
      .catch((error: Error) => {
        if (active) setErr(error.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const selectedTeam = myTeams.find((t) => t.id === selectedId) || myTeams[0]

  return (
    <>
      <PageHeader
        title="QR Hub"
        subtitle="Visit, download, and share squad invite QR codes"
        right={
          <button type="button" className="btn ghost small" onClick={() => nav(-1)}>
            <ArrowLeft size={16} /> Back
          </button>
        }
      />

      {err && <div className="error-banner" role="alert">{err}</div>}
      {loading && <SkeletonList count={2} />}

      {!loading && (
        <>
          <div className="section-head">
            <span className="section-label">Team Invite QRs ({myTeams.length})</span>
            <Link to="/join" className="btn soft small">
              <QrCode size={15} /> Join a team
            </Link>
          </div>

          {myTeams.length > 1 && (
            <div className="scroller" role="region" aria-label="Select team QR">
              {myTeams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`badge ${selectedTeam?.id === t.id ? 'on' : ''}`}
                  aria-pressed={selectedTeam?.id === t.id}
                  onClick={() => setSelectedId(t.id)}
                >
                  {t.title}
                </button>
              ))}
            </div>
          )}

          {selectedTeam && selectedTeam.join_code ? (
            <QrCard
              title={selectedTeam.title}
              subtitle="Download or show this QR so teammates can join your squad"
              value={selectedTeam.join_code}
              codeLabel={`Invite Code: ${selectedTeam.join_code}`}
              copyValue={selectedTeam.join_code}
              filename={`squadup-${selectedTeam.title}-qr.png`}
              footer={`Join "${selectedTeam.title}" · Code ${selectedTeam.join_code}`}
              visitTo={`/project/${selectedTeam.id}`}
              visitLabel="Open team"
              size={180}
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No squad QRs yet"
              hint="Start a project or join a squad to get a downloadable team invite QR."
              action={
                <div className="chips" style={{ justifyContent: 'center' }}>
                  <Link to="/" className="btn small"><Compass size={15} /> Explore teams</Link>
                  <Link to="/join" className="btn soft small"><QrCode size={15} /> Join a team</Link>
                </div>
              }
            />
          )}

          {me && (
            <>
              <div className="section-head">
                <span className="section-label">Your Builder QR</span>
              </div>
              <QrCard
                title={me.name}
                subtitle="Downloadable SquadUp builder card"
                value={JSON.stringify({ type: 'squadup-user', id: me.id, name: me.name, skills: me.skills })}
                codeLabel={me.skills.slice(0, 3).join(' · ') || me.email}
                filename={`squadup-${me.name}-builder-qr.png`}
                footer={me.college || me.email}
                size={168}
              />
            </>
          )}
        </>
      )}
    </>
  )
}
