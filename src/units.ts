// Display preferences. The database always stores weight in kg, distance in km and
// times as 24h; these only change what is shown and typed.

export type WeightUnit = 'kg' | 'lb'
export type DistanceUnit = 'km' | 'mi'
export type TimeFormat = '24h' | '12h'

export type AppSettings = {
  program_start_date: string
  weight_unit: WeightUnit
  distance_unit: DistanceUnit
  time_format: TimeFormat
  calibration_start: string | null // energy calibration start date, if any
}

// Must match the column defaults in supabase/schema.sql.
export const DEFAULT_PREFS: Omit<AppSettings, 'program_start_date'> = {
  weight_unit: 'kg',
  distance_unit: 'km',
  time_format: '24h',
  calibration_start: null,
}

const KG_PER_LB = 0.45359237
const KM_PER_MI = 1.609344

export function kgToUnit(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg / KG_PER_LB
}

export function unitToKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${kgToUnit(kg, unit).toFixed(1)} ${unit}`
}

export function kmToUnit(km: number, unit: DistanceUnit): number {
  return unit === 'km' ? km : km / KM_PER_MI
}

export function unitToKm(value: number, unit: DistanceUnit): number {
  return unit === 'km' ? value : value * KM_PER_MI
}

// Distance for an input box: up to 2 decimals, no trailing zeros ("5", "5.2", "5.25").
export function distanceInput(km: number, unit: DistanceUnit): string {
  return String(Math.round(kmToUnit(km, unit) * 100) / 100)
}

export function formatDistance(km: number, unit: DistanceUnit): string {
  return `${kmToUnit(km, unit).toFixed(1)} ${unit}`
}

// "08:10" -> "08:10" (24h) or "8:10 AM" (12h).
export function formatTime(hhmm: string, format: TimeFormat): string {
  if (format === '24h') return hhmm
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
