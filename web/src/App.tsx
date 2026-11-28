import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { Bell, Compass, QrCode, Search, User, WifiOff, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api, getToken, setToken } from './api.ts'
import { PUSH_RECEIVED_EVENT, getPushToken, isNative, registerPush } from './native.ts'
import type { PushMessage } from './native.ts'
import { useBiometricLock } from './biometric/useBiometricLock'
import { LockScreen } from './biometric/LockScreen'
import Login from './pages/Login.tsx'
import Feed from './pages/Feed.tsx'
import ProjectPage from './pages/ProjectPage.tsx'
import Agent from './pages/Agent.tsx'
import Profile from './pages/Profile.tsx'
import Join from './pages/Join.tsx'

const TABS: [string, LucideIcon, string][] = [
  ['/', Compass, 'Explore'],
  ['/agent', Search, 'Find'],
  ['/join', QrCode, 'Join'],
  ['/profile', User, 'Profile'],
]

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()))
  const [offline, setOffline] = useState(false)
  const [notice, setNotice] = useState<PushMessage | null>(null)
  const navigate = useNavigate()
  // Only lock when someone is signed in: there's nothing to protect otherwise.
  const lock = useBiometricLock(authed)

  useEffect(() => {
    const onOffline = () => setOffline(true)
    const onExpired = () => {
      setToken(null)
      setAuthed(false)
    }
    window.addEventListener('offline-data', onOffline)
    window.addEventListener('auth-expired', onExpired)
    return () => {
      window.removeEventListener('offline-data', onOffline)
      window.removeEventListener('auth-expired', onExpired)
    }
  }, [])

  // A notification that arrives while the app is open shows as a banner for a few seconds.
  useEffect(() => {
    const onPush = (e: Event) => setNotice((e as CustomEvent<PushMessage>).detail)
    window.addEventListener(PUSH_RECEIVED_EVENT, onPush)
    return () => window.removeEventListener(PUSH_RECEIVED_EVENT, onPush)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (authed && isNative) {
      void registerPush((t) => {
        void api.pushToken(t).catch(() => {})
      })
    }
  }, [authed])

  const logout = () => {
    // Stop this device getting the signed-out user's notifications. Sent before the
    // login token is cleared, because the request needs it.
    const pushToken = getPushToken()
    if (pushToken) void api.removePushToken(pushToken).catch(() => {})
    setToken(null)
    setAuthed(false)
  }

  if (!authed) {
    return (
      <Login
        onAuth={() => setAuthed(true)}
      />
    )
  }

  if (lock.status !== 'unlocked') {
    return (
      <LockScreen
        status={lock.status}
        error={lock.error}
        onUnlock={() => void lock.unlock()}
        onSkip={lock.skip}
        onSignOut={logout}
      />
    )
  }

  return (
    <div className="app">
      {offline && (
        <div className="banner" role="status">
          <WifiOff size={15} /> Offline mode · showing saved data
        </div>
      )}
      {notice && (
        <div className="push-toast" role="status">
          <button
            type="button"
            className="push-toast-body"
            onClick={() => {
              navigate(notice.route)
              setNotice(null)
            }}
          >
            <Bell size={18} />
            <span>
              <strong>{notice.title}</strong>
              {notice.body}
            </span>
          </button>
          <button type="button" className="push-toast-close" aria-label="Dismiss" onClick={() => setNotice(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      <main>
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/project/:id" element={<ProjectPage />} />
          <Route path="/agent" element={<Agent />} />
          <Route path="/join" element={<Join />} />
          <Route path="/profile" element={<Profile onLogout={logout} onLock={lock.lockNow} />} />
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
