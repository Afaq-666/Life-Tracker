import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import Header, { HeaderArrow } from './Header'
import { SectionLabel, friendlyError } from './ui'
import { addDays, formatWeekRange, todayISO, weekNumber, weekStartOf } from './dates'
import { DAILY_COLUMNS, summarizeWeek, type DailyRow, type WeekSummary } from './analytics'
import { formatTime, kgToUnit, unitToKg, type AppSettings } from './units'

type Form = { weight: string; job_applications: string }
const EMPTY: Form = { weight: '', job_applications: '' }

const MAX_WEIGHT_KG = 999.99 // numeric(5,2)

export default function Week({
  userId,
  settings,
  active,
}: {
  userId: string
  settings: AppSettings
  active: boolean
}) {
  const unit = settings.weight_unit
  const firstWeek = weekStartOf(settings.program_start_date)
  const [currentWeek, setCurrentWeek] = useState(() => weekStartOf(todayISO()))
  const [ws, setWs] = useState(currentWeek) // selected week's Monday
  const [form, setForm] = useState<Form>(EMPTY)
  const [saved, setSaved] = useState<Form>(EMPTY)
  const [savedKg, setSavedKg] = useState<number | null>(null) // exact stored kg, so lb round-trips don't drift
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [summary, setSummary] = useState<WeekSummary | null>(null)
  const [summaryError, setSummaryError] = useState('')
  const savedTimer = useRef<number | undefined>(undefined)

  const dirty = JSON.stringify(form) !== JSON.stringify(saved)
  const week = weekNumber(ws, settings.program_start_date)

  // Load the weekly row for the selected week. Reloads if the weight unit changes.
  useEffect(() => {
    let cancelled = false
    setLoadState('loading')
    setSaveError('')
    supabase
      .from('weekly_logs')
      .select('weight_kg, job_applications')
      .eq('week_start', ws)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          setLoadError(friendlyError(error.message))
          setLoadState('error')
          return
        }
        // numeric comes back as a number (or string on some setups), so coerce.
        const kg = data?.weight_kg == null ? null : Number(data.weight_kg)
        const loaded: Form = {
          weight: kg == null ? '' : kgToUnit(kg, unit).toFixed(1),
          job_applications: data?.job_applications == null ? '' : String(data.job_applications),
        }
        setSavedKg(kg)
        setForm(loaded)
        setSaved(loaded)
        setLoadState('ready')
      })
    return () => {
      cancelled = true
    }
  }, [ws, unit, reloadKey])

  // Read-only summary of the week's daily logs. Refreshes each time this tab is opened,
  // so days saved on the Today screen show up.
  useEffect(() => {
    if (!active) return
    let cancelled = false
    setSummaryError('')
    supabase
      .from('daily_logs')
      .select(DAILY_COLUMNS)
      .gte('log_date', ws)
      .lte('log_date', addDays(ws, 6))
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          setSummaryError(friendlyError(error.message))
          return
        }
        setSummary(summarizeWeek((data ?? []) as unknown as DailyRow[], ws, week, ws === currentWeek))
      })
    return () => {
      cancelled = true
    }
  }, [ws, week, currentWeek, active])

  // When the tab is opened on a new week, move to it (unless mid-edit).
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  useEffect(() => {
    if (!active) return
    const now = weekStartOf(todayISO())
    if (now === currentWeek) return
    setCurrentWeek(now)
    if (!dirtyRef.current) setWs((w) => (w === currentWeek ? now : w))
  }, [active, currentWeek])

  // If the start date moves later in Settings, don't sit on a week before Week 1.
  useEffect(() => {
    setWs((w) => (w < firstWeek ? (firstWeek > currentWeek ? currentWeek : firstWeek) : w))
  }, [firstWeek, currentWeek])

  useEffect(() => () => window.clearTimeout(savedTimer.current), [])

  function goTo(next: string) {
    if (next < firstWeek || next > currentWeek || saving) return
    if (dirty && !window.confirm('Discard unsaved changes for this week?')) return
    setJustSaved(false)
    setWs(next)
  }

  function set<K extends keyof Form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
    setJustSaved(false)
  }

  async function save() {
    // Weight: accept "58.4" or "58,4", keep one decimal, store in kg.
    let weightKg: number | null = null
    const w = form.weight.trim().replace(',', '.')
    if (w !== '') {
      if (form.weight === saved.weight && savedKg != null) {
        weightKg = savedKg // unchanged: keep the exact stored value
      } else {
        const n = Math.round(Number(w) * 10) / 10
        if (!Number.isFinite(n) || n <= 0) {
          setSaveError(`Weight must be a number above 0 ${unit}.`)
          return
        }
        weightKg = Math.round(unitToKg(n, unit) * 100) / 100
        if (weightKg > MAX_WEIGHT_KG) {
          setSaveError('That weight looks too high. Check the number and unit.')
          return
        }
      }
    }

    let apps: number | null = null
    const a = form.job_applications.trim()
    if (a !== '') {
      apps = Number(a)
      if (!Number.isInteger(apps) || apps < 0) {
        setSaveError('Job applications must be a whole number, 0 or more.')
        return
      }
    }

    setSaving(true)
    setSaveError('')
    const { error } = await supabase
      .from('weekly_logs')
      .upsert(
        { user_id: userId, week_start: ws, weight_kg: weightKg, job_applications: apps },
        { onConflict: 'user_id,week_start' },
      )
    setSaving(false)
    if (error) {
      setSaveError(`Not saved: ${friendlyError(error.message)}`)
      return
    }
    const stored: Form = {
      weight: weightKg == null ? '' : kgToUnit(weightKg, unit).toFixed(1),
      job_applications: apps == null ? '' : String(apps),
    }
    setSavedKg(weightKg)
    setForm(stored)
    setSaved(stored)
    setJustSaved(true)
    window.clearTimeout(savedTimer.current)
    savedTimer.current = window.setTimeout(() => setJustSaved(false), 2000)
  }

  return (
    <>
      <Header>
        <HeaderArrow direction="prev" label="Previous week" disabled={ws <= firstWeek} onClick={() => goTo(addDays(ws, -7))} />
        <span className="px-3">
          <span className="font-semibold">Week {week}</span>
          {ws === currentWeek && <span className="text-zinc-500"> · this week</span>}
        </span>
        <HeaderArrow direction="next" label="Next week" disabled={ws >= currentWeek} onClick={() => goTo(addDays(ws, 7))} />
      </Header>

      <p className="mb-3 px-1 text-center text-sm text-zinc-600">
        Week {week}, {formatWeekRange(ws)}
      </p>

      {loadState === 'error' ? (
        <div className="glass rounded-3xl p-5">
          <p className="mb-4 text-red-700">Could not load this week: {loadError}</p>
          <button onClick={() => setReloadKey((k) => k + 1)} className="glass-btn h-12 w-full rounded-2xl font-medium">
            Retry
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <fieldset
            disabled={loadState !== 'ready' || saving}
            className={`flex flex-col gap-3 transition-opacity ${loadState === 'loading' ? 'opacity-50' : ''}`}
          >
            <section className="glass flex flex-col gap-1.5 rounded-3xl p-3">
              <div className="flex items-center gap-2">
                <span className="flex-1 px-1">
                  <SectionLabel>Weight</SectionLabel>
                </span>
                <NumberBox
                  label={`Weight in ${unit}`}
                  value={form.weight}
                  onChange={(v) => set('weight', v)}
                  suffix={unit}
                  decimal
                />
              </div>
              <span className="px-1 text-xs text-zinc-500">Weigh under same conditions as previous weeks.</span>
            </section>

            <section className="glass flex items-center gap-2 rounded-3xl p-3">
              <span className="flex-1 px-1">
                <SectionLabel>Job applications</SectionLabel>
              </span>
              <NumberBox
                label="Job applications this week"
                value={form.job_applications}
                onChange={(v) => set('job_applications', v)}
              />
            </section>

            <button type="submit" className="glass-btn-primary h-12 rounded-2xl font-medium">
              {saving ? 'Saving…' : justSaved ? 'Saved ✓' : 'Save'}
            </button>
            {saveError && <p className="px-1 text-sm text-red-700">{saveError}</p>}
            {!saveError && dirty && !saving && <p className="px-1 text-center text-xs text-zinc-500">Unsaved changes</p>}
          </fieldset>
        </form>
      )}

      <SummaryCard summary={summary?.weekStart === ws ? summary : null} error={summaryError} settings={settings} />
    </>
  )
}

function NumberBox({
  label,
  value,
  onChange,
  suffix,
  decimal,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  suffix?: string
  decimal?: boolean
}) {
  return (
    <label className="glass-input flex h-11 w-32 shrink-0 items-center rounded-xl pr-3">
      <input
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        aria-label={label}
        placeholder="0"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full w-full min-w-0 bg-transparent pl-3 text-right text-base outline-none"
      />
      {suffix && <span className="pl-1 text-sm text-zinc-500">{suffix}</span>}
    </label>
  )
}

function SummaryCard({
  summary,
  error,
  settings,
}: {
  summary: WeekSummary | null
  error: string
  settings: AppSettings
}) {
  if (error) return <p className="mt-4 px-1 text-sm text-red-700">Could not load the week summary: {error}</p>
  if (!summary) return <div className="glass mt-4 rounded-3xl p-4 text-sm text-zinc-500">Loading summary…</div>

  const s = summary
  const rows: [string, string][] = [
    ['Days logged', `${s.daysLogged}/7`],
    ['Wake in window', s.wakeLogged ? `${s.wakeInWindow}/${s.wakeLogged}` : '–'],
    ['Avg wake', s.avgWake ? formatTime(s.avgWake, settings.time_format) : '–'],
    ['Wake target', s.wakeTarget],
    ['3-meal days', String(s.threeMealDays)],
    ['Meal target', s.mealTarget],
    ['Deep blocks', s.deepMinutes ? `${s.deepBlocks} · ${s.deepMinutes} min` : String(s.deepBlocks)],
    ['Avg energy', s.avgEnergy == null ? '–' : s.avgEnergy.toFixed(1)],
  ]
  return (
    <section className="glass mt-4 rounded-3xl p-4">
      <h2 className="mb-2 text-sm font-medium text-zinc-700">Week summary</h2>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-zinc-500">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
