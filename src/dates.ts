// All "what day is it" logic uses Asia/Karachi, whatever the device timezone.
export const TIMEZONE = 'Asia/Karachi'

// Today's date in Karachi as YYYY-MM-DD.
export function todayISO(): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date())
}

// Current Karachi time as HH:MM (24h), for the "Now" buttons.
export function nowTimeHHMM(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date())
}

// YYYY-MM-DD plus n days. Works on the calendar date only, so no DST/timezone drift.
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// A timestamp as ISO 8601 in Karachi time, e.g. "2026-12-16T22:44:00+05:00".
// Asia/Karachi is a fixed UTC+5 (no daylight saving), so a fixed offset is exact.
export function toKarachiISO(ts: string | Date): string {
  // Postgres sends microseconds (".123456"); trim to milliseconds so every browser parses it.
  const input = typeof ts === 'string' ? ts.replace(/(\.\d{3})\d+/, '$1') : ts
  const ms = new Date(input).getTime() + 5 * 3_600_000
  return `${new Date(ms).toISOString().slice(0, 19)}+05:00`
}

// Day number (1-based) of `iso` within a window starting at `start`, or null if outside it.
export function dayInWindow(iso: string, start: string | null, length: number): number | null {
  if (!start || iso < start) return null
  const n = Math.round((Date.parse(iso) - Date.parse(start)) / 86_400_000) + 1
  return n <= length ? n : null
}

// Monday of the week (Mon to Sun) containing this date.
export function weekStartOf(iso: string): string {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(iso, -((day + 6) % 7))
}

// Week 1 is the week containing the program start date.
export function weekNumber(iso: string, programStart: string): number {
  const ms = Date.parse(weekStartOf(iso)) - Date.parse(weekStartOf(programStart))
  return Math.round(ms / (7 * 86_400_000)) + 1
}

// "Mon 14 Dec to Sun 20 Dec"
export function formatWeekRange(weekStart: string): string {
  return `${formatShort(weekStart)} to ${formatShort(addDays(weekStart, 6))}`
}

// "Thu 17 Dec" for a YYYY-MM-DD date (the date itself, no timezone shift).
export function formatShort(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${iso}T00:00:00Z`))
}
