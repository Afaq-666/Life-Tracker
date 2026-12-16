// All "what day is it" logic uses Asia/Karachi, whatever the device timezone.
export const TIMEZONE = 'Asia/Karachi'

// Today's date in Karachi as YYYY-MM-DD.
export function todayISO(): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date())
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
