// Weekly summary maths (spec 8.1), shared by the Week screen and Analytics.
import {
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
  run_km: number | string | null // numeric may arrive as a string
  run_minutes: number | null
}

export const DAILY_COLUMNS =
  'log_date, wake_time, meal_1_time, meal_1_note, meal_2_time, meal_2_note, meal_3_time, meal_3_note, ' +
  'snack_time, snack_note, deep_block_done, deep_block_minutes, deep_block_note, energy_3pm, run_km, run_minutes'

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
