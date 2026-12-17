import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import Header from './Header'
import { friendlyError } from './ui'
import { addDays, formatShort, formatWeekRange, todayISO, weekNumber, weekStartOf } from './dates'
import { DAILY_COLUMNS, isLogged, mealCount, summarizeWeek, toMinutes, type DailyRow, type WeekSummary } from './stats'
import CalibrationSection from './Calibration'
import { AppsChart, EnergyChart, MealsChart, WakeChart, WeightChart, type DayPoint, type WeekPoint } from './Charts'
import { formatDistance, formatTime, formatWeight, kgToUnit, type AppSettings } from './units'

type Range = '4w' | 'all'
type WeeklyRow = { week_start: string; weight_kg: number | string | null; job_applications: number | null }

export default function Analytics({ settings, active }: { settings: AppSettings; active: boolean }) {
  const [range, setRange] = useState<Range>('4w')
  const [daily, setDaily] = useState<DailyRow[] | null>(null)
  const [weekly, setWeekly] = useState<WeeklyRow[]>([])
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const start = settings.program_start_date
  const today = todayISO()
  const currentWeek = weekStartOf(today)
  const firstWeek = weekStartOf(start)
  // Last 4 weeks = this week and the 3 before it, never before Week 1.
  const from = range === 'all' ? firstWeek : maxDate(firstWeek, addDays(currentWeek, -21))

  // Reload whenever the tab is opened or the range changes, so new entries show up.
  useEffect(() => {
    if (!active) return
    let cancelled = false
    setError('')
    Promise.all([
      supabase.from('daily_logs').select(DAILY_COLUMNS).gte('log_date', from).order('log_date'),
      supabase.from('weekly_logs').select('week_start, weight_kg, job_applications').gte('week_start', from).order('week_start'),
    ]).then(([d, w]) => {
      if (cancelled) return
      const err = d.error ?? w.error
      if (err) {
        setError(friendlyError(err.message))
        return
      }
      setDaily((d.data ?? []) as unknown as DailyRow[])
      setWeekly((w.data ?? []) as WeeklyRow[])
    })
    return () => {
      cancelled = true
    }
  }, [active, from, reloadKey])

  const weeks = useMemo(() => {
    const list: string[] = []
    for (let ws = from; ws <= currentWeek; ws = addDays(ws, 7)) list.push(ws)
    return list
  }, [from, currentWeek])

  const summaries: WeekSummary[] = useMemo(
    () => (daily ? weeks.map((ws) => summarizeWeek(daily, ws, weekNumber(ws, start), ws === currentWeek)) : []),
    [daily, weeks, start, currentWeek],
  )

  // One point per calendar day from the first loggable day to today; unlogged days are null (gaps).
  const dayPoints: DayPoint[] = useMemo(() => {
    if (!daily) return []
    const byDate = new Map(daily.map((r) => [r.log_date, r]))
    const points: DayPoint[] = []
    for (let d = maxDate(from, start); d <= today; d = addDays(d, 1)) {
      const r = byDate.get(d)
      const logged = r != null && isLogged(r)
      points.push({
        date: d,
        label: formatShort(d).slice(4), // "14 Dec"
        wake: r?.wake_time ? toMinutes(r.wake_time) : null,
        meals: logged ? mealCount(r) : null,
        energy: r?.energy_3pm ?? null,
      })
    }
    return points
  }, [daily, from, start, today])

  const weeklyByStart = useMemo(() => new Map(weekly.map((w) => [w.week_start, w])), [weekly])
  const weekPoints: WeekPoint[] = weeks.map((ws) => {
    const w = weeklyByStart.get(ws)
    return {
      label: `W${weekNumber(ws, start)}`,
      range: formatWeekRange(ws),
      weight: w?.weight_kg == null ? null : Math.round(kgToUnit(Number(w.weight_kg), settings.weight_unit) * 10) / 10,
      apps: w?.job_applications ?? null,
    }
  })

  return (
    <>
      <Header>
        <span className="pr-2 pl-3 font-semibold">Analytics</span>
        <div className="flex rounded-full bg-white/40 p-0.5">
          {(['4w', 'all'] as const).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={`h-8 rounded-full px-3 text-sm ${
                range === r ? 'bg-white/90 font-medium text-zinc-900 shadow-sm' : 'text-zinc-500 active:bg-white/60'
              }`}
            >
              {r === '4w' ? '4 weeks' : 'All time'}
            </button>
          ))}
        </div>
      </Header>

      {error ? (
        <div className="glass rounded-3xl p-5">
          <p className="mb-4 text-red-700">Could not load analytics: {error}</p>
          <button onClick={() => setReloadKey((k) => k + 1)} className="glass-btn h-12 w-full rounded-2xl font-medium">
            Retry
          </button>
        </div>
      ) : !daily ? (
        <div className="glass rounded-3xl p-5 text-sm text-zinc-500">Loading…</div>
      ) : (
        // Phone: one column. Tablet: 2 columns, wake chart full width.
        // Desktop: daily charts three across, weekly charts two across.
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="md:col-span-2 xl:col-span-6">
            <SummaryTable summaries={summaries} weekly={weeklyByStart} settings={settings} />
          </div>
          <CalibrationSection settings={settings} active={active} />
          <div className="md:col-span-2 xl:col-span-2">
            <WakeChart data={dayPoints} timeFormat={settings.time_format} />
          </div>
          <div className="xl:col-span-2">
            <MealsChart data={dayPoints} />
          </div>
          <div className="xl:col-span-2">
            <EnergyChart data={dayPoints} />
          </div>
          <div className="xl:col-span-3">
            <WeightChart data={weekPoints} unit={settings.weight_unit} />
          </div>
          <div className="xl:col-span-3">
            <AppsChart data={weekPoints} />
          </div>
        </div>
      )}
    </>
  )
}

function maxDate(a: string, b: string) {
  return a > b ? a : b
}

// One row per week, newest first. Scrolls sideways on a phone; the Week column stays put.
function SummaryTable({
  summaries,
  weekly,
  settings,
}: {
  summaries: WeekSummary[]
  weekly: Map<string, WeeklyRow>
  settings: AppSettings
}) {
  const head = ['Days logged', 'Wake in window', 'Avg wake', 'Wake target', '3-meal days', 'Meal target', 'Deep blocks', 'Avg energy', 'Run days', 'Run distance', 'Weight', 'Applications']
  return (
    <section className="glass overflow-hidden rounded-3xl">
      <h3 className="px-4 pt-4 pb-2 text-sm font-medium text-zinc-700">Weekly summary</h3>
      <div className="overflow-x-auto pb-2">
        <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left text-xs text-zinc-500">
              <th className="sticky left-0 z-[1] bg-zinc-100/95 py-2 pr-3 pl-4 font-medium">Week</th>
              {head.map((h) => (
                <th key={h} className="px-3 py-2 text-right font-medium whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {[...summaries].reverse().map((s) => {
              const w = weekly.get(s.weekStart)
              const cells = [
                `${s.daysLogged}/7`,
                s.wakeLogged ? `${s.wakeInWindow}/${s.wakeLogged}` : '–',
                s.avgWake ? formatTime(s.avgWake, settings.time_format) : '–',
                s.wakeTarget,
                String(s.threeMealDays),
                s.mealTarget,
                s.deepMinutes ? `${s.deepBlocks} · ${s.deepMinutes} min` : String(s.deepBlocks),
                s.avgEnergy == null ? '–' : s.avgEnergy.toFixed(1),
                String(s.runDays),
                s.runKm ? formatDistance(s.runKm, settings.distance_unit) : '–',
                w?.weight_kg == null ? '–' : formatWeight(Number(w.weight_kg), settings.weight_unit),
                w?.job_applications == null ? '–' : String(w.job_applications),
              ]
              return (
                <tr key={s.weekStart} className="border-t border-white/60">
                  <th scope="row" className="sticky left-0 z-[1] border-t border-white/60 bg-zinc-100/95 py-2 pr-3 pl-4 text-left font-normal whitespace-nowrap">
                    <span className="font-medium">Week {s.week}</span>
                    <span className="block text-xs text-zinc-500">{formatWeekRange(s.weekStart).replace(/(Mon|Sun) /g, '')}</span>
                  </th>
                  {cells.map((c, i) => (
                    <td key={head[i]} className="border-t border-white/60 px-3 py-2 text-right whitespace-nowrap">
                      {c}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
