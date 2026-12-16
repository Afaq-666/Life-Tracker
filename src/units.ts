// Display preferences. The database always stores weight in kg and times as 24h;
// these only change what is shown and typed.

export type WeightUnit = 'kg' | 'lb'
export type TimeFormat = '24h' | '12h'

export type AppSettings = {
  program_start_date: string
  weight_unit: WeightUnit
  time_format: TimeFormat
}

// Must match the column defaults in supabase/schema.sql.
export const DEFAULT_WEIGHT_UNIT: WeightUnit = 'kg'
export const DEFAULT_TIME_FORMAT: TimeFormat = '24h'

const KG_PER_LB = 0.45359237

export function kgToUnit(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg / KG_PER_LB
}

export function unitToKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${kgToUnit(kg, unit).toFixed(1)} ${unit}`
}

// "08:10" -> "08:10" (24h) or "8:10 AM" (12h).
export function formatTime(hhmm: string, format: TimeFormat): string {
  if (format === '24h') return hhmm
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
