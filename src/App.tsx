import { Suspense, lazy, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isConfigured, supabase } from './supabase'
import Login from './Login'
import StartDateSetup from './StartDateSetup'
import Today from './Today'
import Week from './Week'
import Settings from './Settings'
import ExportButton from './Export'
import { DEFAULT_PREFS, type AppSettings } from './units'

// Charts are heavy: load them only when Analytics is first opened, so Today opens fast.
const Analytics = lazy(() => import('./Analytics'))

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return <Authed />
}

function NotConfigured() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-5">
      <div className="glass rounded-3xl p-6 text-sm text-zinc-700">
        <h1 className="mb-2 text-lg font-semibold">App not configured</h1>
        <p>
          This build has no Supabase settings. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>{' '}
          as <strong>build</strong> variables in your hosting settings (or in <code>.env</code> locally), then rebuild.
        </p>
      </div>
    </main>
  )
}

function Authed() {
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
  const [analyticsOpened, setAnalyticsOpened] = useState(false)

  async function loadSettings() {
    setStatus('loading')
    const { data, error } = await supabase
      .from('settings')
      .select('program_start_date, weight_unit, distance_unit, time_format, calibration_start')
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
          setSettings({ program_start_date: d, ...DEFAULT_PREFS })
          setStatus('ready')
        }}
      />
    )
  }

  // All tabs stay mounted (just hidden) so switching tabs never loses unsaved input.
  return (
    <div className="min-h-dvh">
      {/* Top and bottom padding clear the floating header and tab pill. */}
      {/* Analytics goes wide on bigger screens; the forms stay phone-width. */}
      <main
        className={`mx-auto w-full px-4 pt-[calc(env(safe-area-inset-top)+5rem)] ${
          tab === 'analytics' && !showSettings
            ? // extra room so Export / Settings / Log out sit well clear of the tab pill
              'max-w-md pb-[calc(env(safe-area-inset-bottom)+9rem)] md:max-w-6xl md:px-6'
            : 'max-w-md pb-[calc(env(safe-area-inset-bottom)+6.5rem)]'
        }`}
      >
        <div hidden={tab !== 'today'}>
          <Today userId={userId} startDate={settings.program_start_date} distanceUnit={settings.distance_unit}
            calibrationStart={settings.calibration_start}
          />
        </div>
        <div hidden={tab !== 'week'}>
          <Week userId={userId} settings={settings} active={tab === 'week'} />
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
              {analyticsOpened && (
                <Suspense fallback={<div className="glass rounded-3xl p-5 text-sm text-zinc-500">Loading…</div>}>
                  <Analytics settings={settings} active={tab === 'analytics' && !showSettings} />
                </Suspense>
              )}
              {/* Phone: Export full width, Settings + Log out below. Wider: all three in one row. */}
              <footer className="mt-6 grid grid-cols-2 items-start gap-2 md:mx-auto md:max-w-2xl md:grid-cols-3">
                <div className="col-span-2 md:col-span-1">
                  <ExportButton settings={settings} />
                </div>
                <button
                  onClick={() => setShowSettings(true)}
                  className="glass-btn flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-zinc-700"
                >
                  <GearIcon />
                  Settings
                </button>
                <button
                  onClick={() => {
                    if (window.confirm('Log out of Daily Tracker?')) supabase.auth.signOut()
                  }}
                  className="glass-btn flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-zinc-700"
                >
                  <LogoutIcon />
                  Log out
                </button>
              </footer>
            </>
          )}
        </div>
      </main>
      <TabBar
        tab={tab}
        onChange={(t) => {
          if (t === 'analytics') {
            setAnalyticsOpened(true)
            setShowSettings(false) // tapping Analytics always shows Analytics, even from Settings
          }
          setTab(t)
        }}
      />
    </div>
  )
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

function GearIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg {...iconProps}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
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
