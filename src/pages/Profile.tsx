import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, Fingerprint, Inbox, LogOut, Monitor, Moon, QrCode, Sun } from 'lucide-react'
import { api } from '../api.ts'
import { isNative } from '../native.ts'
import { getTheme, setTheme } from '../theme.ts'
import type { ThemeChoice } from '../theme.ts'
import type { InboxMessage, ProjectSummary, UserProfile } from '../types.ts'
import { QrCard } from '../components/QrCard.tsx'
import { Avatar, EmptyState, PageHeader, SkeletonList } from '../components/ui.tsx'

export default function Profile({ onLogout, onLock }: { onLogout: () => void; onLock?: () => void }) {
  const [me, setMe] = useState<UserProfile | null>(null)
  const [myTeams, setMyTeams] = useState<ProjectSummary[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [qrMode, setQrMode] = useState<'team' | 'profile'>('team')
  const [skills, setSkills] = useState('')
  const [msgs, setMsgs] = useState<InboxMessage[]>([])
  const [theme, setT] = useState<'system' | 'light' | 'dark'>(getTheme() || 'system')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let active = true
    api.me()
      .then((u) => {
        if (!active) return
        setMe(u)
        setSkills(u.skills.join(', '))
      })
      .catch((error: Error) => {
        if (active) setErr(error.message)
      })
    api.projects()
      .then((projects) => {
        if (!active) return
        const joined = projects.filter((p) => p.is_member && p.join_code)
        setMyTeams(joined)
        if (joined[0]) setSelectedTeamId(joined[0].id)
        else setQrMode('profile')
      })
      .catch(() => {})
    api.messages()
      .then((m) => { if (active) setMsgs(m) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  if (!me) {
    return (
      <>
        <PageHeader
          title="Profile"
          right={<button type="button" className="btn ghost small" onClick={onLogout}><LogOut size={15} /> Sign out</button>}
        />
        {err ? <div className="error-banner" role="alert">{err}</div> : <SkeletonList count={2} />}
      </>
    )
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!me) return
    setSaving(true)
    try {
      const u = await api.updateMe({
        name: me.name,
        bio: me.bio,
        availability: me.availability,
        college: me.college,
        skills: skills.split(',').map((s) => s.trim()).filter(Boolean),
      })
      setMe(u)
      setSaved(true)
      setTimeout(() => setSaved(false), 1600)
    } finally {
      setSaving(false)
    }
  }

  const pick = (t: 'system' | 'light' | 'dark') => {
    setT(t)
    setTheme((t === 'system' ? null : t) as ThemeChoice)
  }

  const activeTeam = myTeams.find((t) => t.id === selectedTeamId) || myTeams[0]

  return (
    <>
      <PageHeader
        title="Profile"
        subtitle={me.email}
        right={
          <button type="button" className="btn ghost small" onClick={onLogout}>
            <LogOut size={15} /> Sign out
          </button>
        }
      />

      <article className="card">
        <div className="row-start">
          <Avatar name={me.name} size={48} />
          <div>
            <h3>{me.name}</h3>
            <span className="badge primary" style={{ marginTop: 4 }}>{me.availability || 'Flexible availability'}</span>
          </div>
        </div>
      </article>

      <div className="section-head">
        <span className="section-label">My QR & Team Pass</span>
        <Link to="/qr" className="btn soft small">
          <ExternalLink size={14} /> QR Hub
        </Link>
      </div>

      {myTeams.length > 0 && (
        <div className="segmented" role="group" aria-label="QR mode">
          <button type="button" className={qrMode === 'team' ? 'on' : ''} onClick={() => setQrMode('team')}>
            Team QR ({myTeams.length})
          </button>
          <button type="button" className={qrMode === 'profile' ? 'on' : ''} onClick={() => setQrMode('profile')}>
            My Profile QR
          </button>
        </div>
      )}

      {qrMode === 'team' && myTeams.length > 1 && (
        <div className="scroller" role="region" aria-label="Choose team QR">
          {myTeams.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`badge ${activeTeam?.id === t.id ? 'on' : ''}`}
              aria-pressed={activeTeam?.id === t.id}
              onClick={() => setSelectedTeamId(t.id)}
            >
              {t.title}
            </button>
          ))}
        </div>
      )}

      {qrMode === 'team' && activeTeam?.join_code ? (
        <QrCard
          title={activeTeam.title}
          subtitle="Download PNG or share this QR so teammates can join"
          value={activeTeam.join_code}
          codeLabel={`Invite Code: ${activeTeam.join_code}`}
          copyValue={activeTeam.join_code}
          filename={`squadup-${activeTeam.title}-qr.png`}
          footer={`Join "${activeTeam.title}" · Code ${activeTeam.join_code}`}
          visitTo={`/project/${activeTeam.id}`}
          visitLabel="Open team"
          size={156}
        />
      ) : (
        <QrCard
          title={me.name}
          subtitle="Download your builder QR or visit QR Hub to join other teams"
          value={JSON.stringify({ type: 'squadup-user', id: me.id, name: me.name, skills: me.skills })}
          codeLabel={me.skills.slice(0, 3).join(' · ') || me.email}
          filename={`squadup-${me.name}-builder-qr.png`}
          footer={me.college || me.email}
          visitTo="/join"
          visitLabel="Join a team"
          size={156}
        />
      )}

      <Link to="/join" className="btn soft full">
        <QrCode size={17} /> Scan or upload QR to join another team
      </Link>

      <form className="card" onSubmit={(e) => void save(e)}>
        <h3>Edit details</h3>
        <div className="field">
          <label className="field-label" htmlFor="prof-name">Name</label>
          <input id="prof-name" name="name" value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} required />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="prof-bio">Bio</label>
          <textarea id="prof-bio" name="bio" rows={2} value={me.bio} onChange={(e) => setMe({ ...me, bio: e.target.value })} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="prof-skills">Skills</label>
          <input id="prof-skills" name="skills" value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="React, Flask, Figma" />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="prof-avail">Availability</label>
          <input id="prof-avail" name="availability" value={me.availability} onChange={(e) => setMe({ ...me, availability: e.target.value })} placeholder="Weekends" />
        </div>
        <button className="btn full" type="submit" disabled={saving}>
          {saved ? <><Check size={17} /> Saved</> : saving ? 'Saving...' : 'Save changes'}
        </button>
      </form>

      <div className="section-head"><span className="section-label">Appearance</span></div>
      <div className="segmented" role="group" aria-label="Color theme">
        <button type="button" className={theme === 'system' ? 'on' : ''} onClick={() => pick('system')}>
          <Monitor size={15} /> System
        </button>
        <button type="button" className={theme === 'light' ? 'on' : ''} onClick={() => pick('light')}>
          <Sun size={15} /> Light
        </button>
        <button type="button" className={theme === 'dark' ? 'on' : ''} onClick={() => pick('dark')}>
          <Moon size={15} /> Dark
        </button>
      </div>

      {isNative && onLock && (
        <button type="button" className="btn soft full" onClick={onLock}>
          <Fingerprint size={17} /> Test biometric lock
        </button>
      )}

      <div className="section-head">
        <span className="section-label">Inbox ({msgs.length})</span>
      </div>
      {msgs.map((m) => (
        <article key={m.id} className="card">
          <div className="row-start">
            <Avatar name={m.from.name} size={34} />
            <b>{m.from.name}</b>
          </div>
          <p className="muted">{m.body}</p>
        </article>
      ))}
      {!msgs.length && <EmptyState icon={Inbox} title="Inbox is empty" hint="Messages from teammates will appear here." />}
    </>
  )
}
