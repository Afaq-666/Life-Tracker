import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Login from './Login'
import StartDateSetup from './StartDateSetup'
import { formatShort, todayISO } from './dates'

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
  return <Main key={session.user.id} />
}

type Tab = 'today' | 'week' | 'analytics'

function Main() {
  const [startDate, setStartDate] = useState<string | null>(null)
  const [status, setStatus] = useState<'loading' | 'missing' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('today')

  async function loadSettings() {
    setStatus('loading')
    const { data, error } = await supabase.from('settings').select('program_start_date').maybeSingle()
    if (error) {
      setError(error.message)
      setStatus('error')
    } else if (!data) {
      setStatus('missing')
    } else {
      setStartDate(data.program_start_date)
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
  if (status === 'missing' || !startDate) {
    return (
      <StartDateSetup
        onSaved={(d) => {
          setStartDate(d)
          setStatus('ready')
        }}
      />
    )
  }

  const titles: Record<Tab, string> = { today: 'Today', week: 'Week', analytics: 'Analytics' }
  // Steps 2 and 3 will feed the selected date / week into the header subtitle.
  const subtitle = tab === 'today' ? formatShort(todayISO()) : undefined

  return (
    <div className="min-h-dvh">
      <Header title={titles[tab]} subtitle={subtitle} />
      {/* Top and bottom padding clear the floating header and tab pill. */}
      <main className="mx-auto w-full max-w-md px-4 pt-[calc(env(safe-area-inset-top)+5rem)] pb-[calc(env(safe-area-inset-bottom)+7rem)]">
        {tab === 'today' && (
          <div className="glass rounded-3xl p-5 text-zinc-600">
            Today screen comes in step 2. Program start: {formatShort(startDate)}
          </div>
        )}
        {tab === 'week' && <div className="glass rounded-3xl p-5 text-zinc-600">Week screen comes in step 3.</div>}
        {tab === 'analytics' && (
          <div>
            <div className="glass rounded-3xl p-5 text-zinc-600">Analytics comes in step 4.</div>
            <footer className="mt-10 text-center">
              <button onClick={() => supabase.auth.signOut()} className="p-3 text-sm text-zinc-500 underline">
                Log out
              </button>
            </footer>
          </div>
        )}
      </main>
      <TabBar tab={tab} onChange={setTab} />
    </div>
  )
}

// Floating glass pill, centred at the top.
function Header({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-10 flex justify-center">
      <div className="glass pointer-events-auto flex h-11 items-center gap-2 rounded-full px-5">
        <span className="font-semibold">{title}</span>
        {subtitle && <span className="text-zinc-500">· {subtitle}</span>}
      </div>
    </header>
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
