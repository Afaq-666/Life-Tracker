import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { friendlyError } from './ui'
import { addDays, formatShort, todayISO } from './dates'
import { DAILY_COLUMNS, calibrationStats, type Avg, type DailyRow } from './stats'
import { CAL_SERIES, CalibrationChart, type CalPoint } from './Charts'
import { CALIBRATION_DAYS, ENERGY_CHECKINS, WAKE_WINDOW_END, WAKE_WINDOW_START } from './targets'
import { formatTime, type AppSettings } from './units'

// Energy calibration section of Analytics: averages per check-in time, links to wake and
// deep work, and the 3-line chart. Always covers the calibration window, whatever the range.
export default function CalibrationSection({ settings, active }: { settings: AppSettings; active: boolean }) {
  const start = settings.calibration_start
  const [rows, setRows] = useState<DailyRow[] | null>(null)
  const [error, setError] = useState('')
  const today = todayISO()

  useEffect(() => {
    if (!active || !start) return
    let cancelled = false
    setError('')
    supabase
      .from('daily_logs')
      .select(DAILY_COLUMNS)
      .gte('log_date', start)
      .lte('log_date', addDays(start, CALIBRATION_DAYS - 1))
      .order('log_date')
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setError(friendlyError(error.message))
        else setRows((data ?? []) as unknown as DailyRow[])
      })
    return () => {
      cancelled = true
    }
  }, [active, start])

  const stats = useMemo(() => (start && rows ? calibrationStats(rows, start, today) : null), [rows, start, today])

  // One point per calibration day up to today; missed check-ins are gaps.
  const points: CalPoint[] = useMemo(() => {
    if (!stats || !rows) return []
    const byDate = new Map(rows.map((r) => [r.log_date, r]))
    return Array.from({ length: stats.dayNow }, (_, i) => {
      const d = addDays(stats.start, i)
      const r = byDate.get(d)
      return {
        label: formatShort(d).slice(4),
        energy_1030: r?.energy_1030 ?? null,
        energy_3pm: r?.energy_3pm ?? null,
        energy_2100: r?.energy_2100 ?? null,
      }
    })
  }, [rows, stats])

  if (!start) return null
  if (error) {
    return <p className="px-1 text-sm text-red-700 md:col-span-2 xl:col-span-6">Could not load the calibration: {error}</p>
  }
  if (!stats) {
    return <div className="glass rounded-3xl p-4 text-sm text-zinc-500 md:col-span-2 xl:col-span-6">Loading calibration…</div>
  }

  const range = `${formatShort(stats.start)} to ${formatShort(stats.end)}`
  const status =
    stats.dayNow === 0 ? `Starts ${formatShort(stats.start)}` : stats.dayNow >= CALIBRATION_DAYS && today > stats.end ? 'Complete' : `Day ${stats.dayNow}/${CALIBRATION_DAYS}`
  const wakeWindow = `${formatTime(WAKE_WINDOW_START, settings.time_format)}–${formatTime(WAKE_WINDOW_END, settings.time_format)}`

  return (
    <>
      <section className="glass flex flex-col gap-3 rounded-3xl p-4 xl:col-span-2">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-medium text-zinc-700">Energy calibration</h3>
            <span className="text-xs font-medium text-zinc-600">{status}</span>
          </div>
          <p className="text-xs text-zinc-500">{range}</p>
        </div>

        {/* Average at each check-in time; the marker matches the chart line. */}
        <div className="grid grid-cols-3 gap-2">
          {stats.slots.map((s, i) => (
            <div key={s.key} className="rounded-2xl bg-white/50 p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-xs text-zinc-600">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: CAL_SERIES[i].color }} aria-hidden />
                {s.label}
              </div>
              <div className="text-xl font-semibold tabular-nums">{s.avg == null ? '–' : s.avg.toFixed(1)}</div>
              <div className="text-[11px] text-zinc-500">
                {s.n} check-in{s.n === 1 ? '' : 's'}
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-zinc-600">
          Check-ins logged: <span className="font-medium tabular-nums">{stats.logged}</span>
          {stats.dayNow > 0 && <span className="tabular-nums"> of {stats.possible} so far</span>}
          <span className="text-zinc-500"> ({CALIBRATION_DAYS * ENERGY_CHECKINS.length} total)</span>
        </p>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-zinc-500">
              <th className="pb-1 text-left font-medium">Day energy when…</th>
              <th className="pb-1 text-right font-medium">Avg</th>
              <th className="pb-1 text-right font-medium">Days</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            <CompareRow label={`Woke ${wakeWindow}`} value={stats.wakeIn} />
            <CompareRow label="Woke outside window" value={stats.wakeOut} />
            <CompareRow label="Deep block done" value={stats.deepYes} />
            <CompareRow label="No deep block" value={stats.deepNo} />
          </tbody>
        </table>
        <p className="text-[11px] text-zinc-500">
          Day energy is the average of that day's check-ins. With few days per row, treat differences as hints, not proof.
        </p>
      </section>

      <div className="md:col-span-1 xl:col-span-4">
        {stats.dayNow === 0 ? (
          <div className="glass rounded-3xl p-4 text-sm text-zinc-500">The chart starts filling in on {formatShort(stats.start)}.</div>
        ) : (
          <CalibrationChart data={points} />
        )}
      </div>
    </>
  )
}

function CompareRow({ label, value }: { label: string; value: Avg }) {
  return (
    <tr className="border-t border-white/60">
      <td className="py-1.5 pr-2 text-zinc-700">{label}</td>
      <td className="py-1.5 text-right font-medium">{value.avg == null ? '–' : value.avg.toFixed(1)}</td>
      <td className="py-1.5 text-right text-zinc-500">{value.n}</td>
    </tr>
  )
}
