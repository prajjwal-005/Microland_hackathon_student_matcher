import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { Compass, Fingerprint, QrCode, Search, User, WifiOff } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api, getToken, setToken } from './api.ts'
import { biometricUnlock, isNative, registerPush } from './native.ts'
import Login from './pages/Login.tsx'
import Feed from './pages/Feed.tsx'
import ProjectPage from './pages/ProjectPage.tsx'
import Agent from './pages/Agent.tsx'
import Profile from './pages/Profile.tsx'
import Join from './pages/Join.tsx'
import QrHub from './pages/QrHub.tsx'

const TABS: [string, LucideIcon, string][] = [
  ['/', Compass, 'Explore'],
  ['/agent', Search, 'Find'],
  ['/join', QrCode, 'Join'],
  ['/profile', User, 'Profile'],
]

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()))
  const [locked, setLocked] = useState(isNative && Boolean(getToken()))
  const [lockErr, setLockErr] = useState('')
  const [offline, setOffline] = useState(false)

  const unlock = async () => {
    setLockErr('')
    const res = await biometricUnlock()
    setLocked(!res.ok)
    if (!res.ok && res.error) setLockErr(res.error)
  }

  useEffect(() => {
    let timer: number | undefined
    if (locked) {
      // Wait briefly for Activity window focus (fixes cold-start BiometricPrompt cancel on ColorOS/Realme UI)
      timer = window.setTimeout(() => {
        void biometricUnlock().then((res) => {
          setLocked(!res.ok)
          if (!res.ok && res.error) setLockErr(res.error)
        })
      }, 350)
    }
    const onOffline = () => setOffline(true)
    const onExpired = () => {
      setToken(null)
      setAuthed(false)
      setLocked(false)
    }
    window.addEventListener('offline-data', onOffline)
    window.addEventListener('auth-expired', onExpired)
    return () => {
      if (timer) window.clearTimeout(timer)
      window.removeEventListener('offline-data', onOffline)
      window.removeEventListener('auth-expired', onExpired)
    }
    // run cold-start lock & event listeners once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (authed && isNative) {
      void registerPush((t) => {
        void api.pushToken(t).catch(() => {})
      })
    }
  }, [authed])

  const logout = () => {
    setToken(null)
    setAuthed(false)
  }

  if (!authed) {
    return (
      <Login
        onAuth={() => {
          setAuthed(true)
          setLocked(false)
        }}
      />
    )
  }

  if (locked) {
    return (
      <div className="center-screen center">
        <div className="brand-mark"><Fingerprint size={28} /></div>
        <h1>SquadUp Locked</h1>
        <p className="muted">Verify your fingerprint or device PIN to continue.</p>
        {lockErr && <div className="error-banner" role="alert">{lockErr}</div>}
        <button type="button" className="btn full" onClick={() => void unlock()}>
          <Fingerprint size={18} /> Unlock with biometrics
        </button>
        <button type="button" className="btn ghost full" onClick={logout}>Sign out</button>
      </div>
    )
  }

  return (
    <div className="app">
      {offline && (
        <div className="banner" role="status">
          <WifiOff size={15} /> Offline mode · showing saved data
        </div>
      )}
      <main>
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/project/:id" element={<ProjectPage />} />
          <Route path="/agent" element={<Agent />} />
          <Route path="/join" element={<Join />} />
          <Route path="/qr" element={<QrHub />} />
          <Route path="/profile" element={<Profile onLogout={logout} onLock={() => { setLocked(true); void unlock() }} />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
      <nav className="tabbar" aria-label="Primary navigation">
        {TABS.map(([to, Icon, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon size={20} strokeWidth={2.1} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
