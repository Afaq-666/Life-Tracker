// Weekly summary maths (spec 8.1), shared by the Week screen and Analytics,
// plus the energy calibration summary.
import {
  CALIBRATION_DAYS,
  ENERGY_CHECKINS,
  MEALS_PER_DAY,
  MIN_THREE_MEAL_DAYS_PER_WEEK,
  WAKE_TARGET_FROM_WEEK,
  WAKE_WINDOW_END,
  WAKE_WINDOW_START,
} from './targets'

export type DailyRow = {
  log_date: string
  wake_time: string | null
  meal_1_time: string | null
  meal_1_note: string | null
  meal_2_time: string | null
  meal_2_note: string | null
  meal_3_time: string | null
  meal_3_note: string | null
  snack_time: string | null
  snack_note: string | null
  deep_block_done: boolean | null
  deep_block_minutes: number | null
  deep_block_note: string | null
  energy_3pm: number | null
  energy_1030: number | null
  energy_2100: number | null
  run_km: number | string | null // numeric may arrive as a string
  run_minutes: number | null
}

export const DAILY_COLUMNS =
  'log_date, wake_time, meal_1_time, meal_1_note, meal_2_time, meal_2_note, meal_3_time, meal_3_note, ' +
  'snack_time, snack_note, deep_block_done, deep_block_minutes, deep_block_note, energy_3pm, energy_1030, energy_2100, run_km, run_minutes'

export type TargetStatus = 'Met' | 'Missed' | 'In progress' | 'n/a' | 'No data'

export type WeekSummary = {
  week: number
  weekStart: string
  daysLogged: number
  wakeLogged: number
  wakeInWindow: number
  avgWake: string | null // HH:MM
  wakeTarget: TargetStatus
  threeMealDays: number
  mealTarget: TargetStatus
  deepBlocks: number
  deepMinutes: number
  avgEnergy: number | null
  runDays: number
  runKm: number
}

// Meal count = filled meal time fields (0 to 3). The snack never counts.
export function mealCount(r: DailyRow): number {
  return [r.meal_1_time, r.meal_2_time, r.meal_3_time].filter(Boolean).length
}

// A day is "logged" if any daily field has something in it.
export function isLogged(r: DailyRow): boolean {
  return (
    r.wake_time != null ||
    mealCount(r) > 0 ||
    r.snack_time != null ||
    Boolean(r.meal_1_note || r.meal_2_note || r.meal_3_note || r.snack_note) ||
    r.deep_block_done != null ||
    r.energy_3pm != null ||
    r.energy_1030 != null ||
    r.energy_2100 != null ||
    hasRun(r)
  )
}

// A run counts if either distance or duration was logged.
export function hasRun(r: DailyRow): boolean {
  return r.run_km != null || r.run_minutes != null
}

// Window is inclusive: 07:00 and 09:00 both count.
export function isWakeInWindow(time: string): boolean {
  const t = time.slice(0, 5)
  return t >= WAKE_WINDOW_START && t <= WAKE_WINDOW_END
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function fromMinutes(total: number): string {
  const m = Math.round(total)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/**
 * Summary for one week. `rows` may contain other weeks; only this week's dates are used.
 * The current (unfinished) week shows "In progress" for both targets.
 */
export function summarizeWeek(
  rows: DailyRow[],
  weekStart: string,
  week: number,
  isCurrentWeek: boolean,
): WeekSummary {
  const end = new Date(Date.parse(weekStart) + 6 * 86_400_000).toISOString().slice(0, 10)
  const days = rows.filter((r) => r.log_date >= weekStart && r.log_date <= end)

  const wakes = days.map((r) => r.wake_time).filter((t): t is string => t != null)
  const inWindow = wakes.filter(isWakeInWindow).length
  const energies = days.map((r) => r.energy_3pm).filter((e): e is number => e != null)
  const threeMealDays = days.filter((r) => mealCount(r) === MEALS_PER_DAY).length

  let wakeTarget: TargetStatus
  if (week < WAKE_TARGET_FROM_WEEK) wakeTarget = 'n/a'
  else if (isCurrentWeek) wakeTarget = 'In progress'
  else if (wakes.length === 0) wakeTarget = 'No data'
  else wakeTarget = inWindow === wakes.length ? 'Met' : 'Missed'

  let mealTarget: TargetStatus
  if (isCurrentWeek) mealTarget = 'In progress'
  else mealTarget = threeMealDays >= MIN_THREE_MEAL_DAYS_PER_WEEK ? 'Met' : 'Missed'

  return {
    week,
    weekStart,
    daysLogged: days.filter(isLogged).length,
    wakeLogged: wakes.length,
    wakeInWindow: inWindow,
    avgWake: wakes.length ? fromMinutes(wakes.reduce((s, t) => s + toMinutes(t), 0) / wakes.length) : null,
    wakeTarget,
    threeMealDays,
    mealTarget,
    deepBlocks: days.filter((r) => r.deep_block_done === true).length,
    deepMinutes: days.reduce((s, r) => s + (r.deep_block_done === true ? (r.deep_block_minutes ?? 0) : 0), 0),
    avgEnergy: energies.length ? Math.round((energies.reduce((s, e) => s + e, 0) / energies.length) * 10) / 10 : null,
    runDays: days.filter(hasRun).length,
    runKm: Math.round(days.reduce((s, r) => s + (r.run_km == null ? 0 : Number(r.run_km)), 0) * 100) / 100,
  }
}

// ---------- Energy calibration ----------

export type Avg = { avg: number | null; n: number } // n = number of values (days or check-ins)

function average(values: number[]): Avg {
  return {
    avg: values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10 : null,
    n: values.length,
  }
}

// A day's energy = mean of whichever of its check-ins were logged.
export function dayEnergy(r: DailyRow): number | null {
  const vals = ENERGY_CHECKINS.map((c) => r[c.key]).filter((v): v is number => v != null)
  return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null
}

export type CalibrationStats = {
  start: string
  end: string
  dayNow: number // calibration day reached so far (0 before it starts, max CALIBRATION_DAYS)
  logged: number // check-ins logged
  possible: number // check-ins possible so far (3 per day reached)
  slots: { key: string; label: string; avg: number | null; n: number }[]
  wakeIn: Avg // daily energy on days woken inside the wake window
  wakeOut: Avg
  deepYes: Avg // daily energy on deep-block days
  deepNo: Avg
}

export function calibrationStats(rows: DailyRow[], start: string, today: string): CalibrationStats {
  const end = new Date(Date.parse(start) + (CALIBRATION_DAYS - 1) * 86_400_000).toISOString().slice(0, 10)
  const days = rows.filter((r) => r.log_date >= start && r.log_date <= end)
  const elapsed = Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000) + 1
  const dayNow = Math.max(0, Math.min(CALIBRATION_DAYS, elapsed))

  const slots = ENERGY_CHECKINS.map((c) => ({
    key: c.key,
    label: c.label,
    ...average(days.map((r) => r[c.key]).filter((v): v is number => v != null)),
  }))
  const energyWhere = (pick: (r: DailyRow) => boolean) =>
    average(days.filter(pick).map(dayEnergy).filter((v): v is number => v != null))

  return {
    start,
    end,
    dayNow,
    logged: slots.reduce((s, x) => s + x.n, 0),
    possible: dayNow * ENERGY_CHECKINS.length,
    slots,
    wakeIn: energyWhere((r) => r.wake_time != null && isWakeInWindow(r.wake_time)),
    wakeOut: energyWhere((r) => r.wake_time != null && !isWakeInWindow(r.wake_time)),
    deepYes: energyWhere((r) => r.deep_block_done === true),
    deepNo: energyWhere((r) => r.deep_block_done === false),
  }
}
