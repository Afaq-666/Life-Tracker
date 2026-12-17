import { useState } from 'react'
import { supabase } from './supabase'
import { friendlyError } from './ui'
import { TIMEZONE, addDays, todayISO, toKarachiISO, weekNumber } from './dates'
import { DAILY_COLUMNS, mealCount, type DailyRow } from './stats'
import {
  CALIBRATION_DAYS,
  ENERGY_CHECKINS,
  MEALS_PER_DAY,
  MIN_THREE_MEAL_DAYS_PER_WEEK,
  WAKE_TARGET_FROM_WEEK,
  WAKE_WINDOW_END,
  WAKE_WINDOW_START,
} from './targets'
import type { AppSettings } from './units'

type Stamped = { created_at: string; updated_at: string }
type WeeklyRow = Stamped & { week_start: string; weight_kg: number | string | null; job_applications: number | null }

const PAGE = 1000 // Supabase returns at most 1000 rows per request

// Fetch every row of a table (own rows only, via RLS), page by page.
async function fetchAll<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order(orderBy)
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    all.push(...((data ?? []) as unknown as T[]))
    if (!data || data.length < PAGE) return all
  }
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null)

// Builds the export JSON (spec section 9) in the browser. Ignores the Analytics range: always everything.
export async function buildExport(settings: AppSettings) {
  const [daily, weekly] = await Promise.all([
    fetchAll<DailyRow & Stamped>('daily_logs', `${DAILY_COLUMNS}, created_at, updated_at`, 'log_date'),
    fetchAll<WeeklyRow>('weekly_logs', 'week_start, weight_kg, job_applications, created_at, updated_at', 'week_start'),
  ])
  const start = settings.program_start_date

  return {
    exported_at: toKarachiISO(new Date()),
    timezone: TIMEZONE,
    program_start_date: start,
    units: { weight: 'kg', distance: 'km', time: '24h' },
    targets: {
      wake_window: `${WAKE_WINDOW_START}-${WAKE_WINDOW_END}`,
      wake_target_from_week: WAKE_TARGET_FROM_WEEK,
      meals_per_day: MEALS_PER_DAY,
      min_three_meal_days_per_week: MIN_THREE_MEAL_DAYS_PER_WEEK,
    },
    energy_calibration: settings.calibration_start
      ? {
          start: settings.calibration_start,
          end: addDays(settings.calibration_start, CALIBRATION_DAYS - 1),
          checkins: ENERGY_CHECKINS.map((c) => ({ field: c.key, time: c.time })),
        }
      : null,
    daily: daily.map((r) => {
      const meals = [
        { slot: 1, time: hhmm(r.meal_1_time), ate: r.meal_1_note },
        { slot: 2, time: hhmm(r.meal_2_time), ate: r.meal_2_note },
        { slot: 3, time: hhmm(r.meal_3_time), ate: r.meal_3_note },
      ]
      return {
        date: r.log_date,
        week: weekNumber(r.log_date, start),
        wake_time: hhmm(r.wake_time),
        meal_times: meals.map((m) => m.time).filter((t): t is string => t != null),
        meal_count: mealCount(r),
        meals: meals.filter((m) => m.time || m.ate),
        snack_time: hhmm(r.snack_time),
        snack_ate: r.snack_note,
        deep_block_done: r.deep_block_done,
        deep_block_minutes: r.deep_block_minutes,
        deep_block_note: r.deep_block_note,
        energy_3pm: r.energy_3pm,
        energy_1030: r.energy_1030,
        energy_2100: r.energy_2100,
        run_km: r.run_km == null ? null : Number(r.run_km),
        run_minutes: r.run_minutes,
        created_at: toKarachiISO(r.created_at),
        updated_at: toKarachiISO(r.updated_at),
      }
    }),
    weekly: weekly.map((w) => ({
      week_start: w.week_start,
      week: weekNumber(w.week_start, start),
      weight_kg: w.weight_kg == null ? null : Number(w.weight_kg),
      job_applications: w.job_applications,
      created_at: toKarachiISO(w.created_at),
      updated_at: toKarachiISO(w.updated_at),
    })),
  }
}

// Save the file. On an iPhone home-screen app a plain download doesn't work well,
// so there it opens the share sheet (Save to Files, AirDrop, etc.) instead.
async function deliver(json: string, fileName: string) {
  const blob = new Blob([json], { type: 'application/json' })
  const standaloneIOS = (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (standaloneIOS) {
    const file = new File([blob], fileName, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] })
      return
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export default function ExportButton({ settings }: { settings: AppSettings }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function handleExport() {
    setBusy(true)
    setMessage(null)
    try {
      const data = await buildExport(settings)
      await deliver(JSON.stringify(data, null, 2), `tracker-export-${todayISO()}.json`)
      setMessage({ ok: true, text: `Exported ${data.daily.length} days and ${data.weekly.length} weeks.` })
    } catch (e) {
      // Closing the share sheet without choosing anything is not an error.
      if (e instanceof DOMException && e.name === 'AbortError') return
      setMessage({ ok: false, text: `Export failed: ${friendlyError(e instanceof Error ? e.message : String(e))}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        onClick={handleExport}
        disabled={busy}
        className="glass-btn flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-zinc-700"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v12" />
          <path d="M7 10l5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
        {busy ? 'Exporting…' : 'Export data'}
      </button>
      {message && (
        <p className={`px-1 text-center text-xs ${message.ok ? 'text-zinc-500' : 'text-red-700'}`}>{message.text}</p>
      )}
    </div>
  )
}
