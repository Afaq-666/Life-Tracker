import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Login from './Login'
import StartDateSetup from './StartDateSetup'
import Today from './Today'
import Header, { HeaderTitle } from './Header'
import Settings from './Settings'
import { DEFAULT_TIME_FORMAT, DEFAULT_WEIGHT_UNIT, type AppSettings } from './units'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authChecked, setAuthChecked] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthChecked(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!authChecked) return <p className="p-6 text-zinc-500">Loading…</p>
  if (!session) return <Login />
  // key resets all screen state if a different user logs in.
  return <Main key={session.user.id} userId={session.user.id} />
}

type Tab = 'today' | 'week' | 'analytics'

function Main({ userId }: { userId: string }) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [status, setStatus] = useState<'loading' | 'missing' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('today')
  const [showSettings, setShowSettings] = useState(false)

  async function loadSettings() {
    setStatus('loading')
    const { data, error } = await supabase
      .from('settings')
      .select('program_start_date, weight_unit, time_format')
      .maybeSingle()
    if (error) {
      setError(error.message)
      setStatus('error')
    } else if (!data) {
      setStatus('missing')
    } else {
      setSettings(data as AppSettings)
      setStatus('ready')
    }
  }

  useEffect(() => {
    loadSettings()
  }, [])

  if (status === 'loading') return <p className="p-6 text-zinc-500">Loading…</p>
  if (status === 'error') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-5">
        <div className="glass rounded-3xl p-6">
          <p className="mb-4 text-red-700">Could not load settings: {error}</p>
          <button onClick={loadSettings} className="glass-btn h-12 w-full rounded-2xl font-medium">
            Retry
          </button>
        </div>
      </main>
    )
  }
  if (status === 'missing' || !settings) {
    return (
      <StartDateSetup
        onSaved={(d) => {
          setSettings({ program_start_date: d, weight_unit: DEFAULT_WEIGHT_UNIT, time_format: DEFAULT_TIME_FORMAT })
          setStatus('ready')
        }}
      />
    )
  }

  // All tabs stay mounted (just hidden) so switching tabs never loses unsaved input.
  return (
    <div className="min-h-dvh">
      {/* Top and bottom padding clear the floating header and tab pill. */}
      <main className="mx-auto w-full max-w-md px-4 pt-[calc(env(safe-area-inset-top)+5rem)] pb-[calc(env(safe-area-inset-bottom)+6.5rem)]">
        <div hidden={tab !== 'today'}>
          <Today userId={userId} startDate={settings.program_start_date} />
        </div>
        <div hidden={tab !== 'week'}>
          <Header>
            <HeaderTitle>Week</HeaderTitle>
          </Header>
          <div className="glass rounded-3xl p-5 text-zinc-600">Week screen comes in step 3.</div>
        </div>
        <div hidden={tab !== 'analytics'}>
          {showSettings ? (
            <Settings
              userId={userId}
              settings={settings}
              onSaved={setSettings}
              onClose={() => setShowSettings(false)}
            />
          ) : (
            <>
              <Header>
                <HeaderTitle>Analytics</HeaderTitle>
              </Header>
              <div className="glass rounded-3xl p-5 text-zinc-600">Analytics comes in step 4.</div>
              <footer className="mt-10 flex justify-center gap-2 text-sm text-zinc-500">
                <button onClick={() => setShowSettings(true)} className="p-3 underline">
                  Settings
                </button>
                <button onClick={() => supabase.auth.signOut()} className="p-3 underline">
                  Log out
                </button>
              </footer>
            </>
          )}
        </div>
      </main>
      <TabBar tab={tab} onChange={setTab} />
    </div>
  )
}

// Floating glass pill, centred at the bottom, within thumb reach.
function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'week', label: 'Week' },
    { id: 'analytics', label: 'Analytics' },
  ]
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-10 flex justify-center">
      <div className="glass pointer-events-auto flex gap-1 rounded-full p-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`h-12 min-w-24 rounded-full px-4 text-base transition-colors ${
              tab === t.id
                ? 'bg-white/80 font-semibold text-zinc-900 shadow-sm'
                : 'text-zinc-500 active:bg-white/40'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  )
}
