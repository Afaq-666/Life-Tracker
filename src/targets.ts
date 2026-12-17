// All targets in one place. Change here, not in components.

export const WAKE_WINDOW_START = '07:00'
export const WAKE_WINDOW_END = '09:00' // inclusive
export const WAKE_TARGET_FROM_WEEK = 3

export const MEALS_PER_DAY = 3
export const MIN_THREE_MEAL_DAYS_PER_WEEK = 6

// Energy calibration: 1–5 energy at three fixed times, for a set number of days.
export const CALIBRATION_DAYS = 14
export const ENERGY_CHECKINS = [
  { key: 'energy_1030', label: '10:30', time: '10:30' },
  { key: 'energy_3pm', label: '3pm', time: '15:00' },
  { key: 'energy_2100', label: '9pm', time: '21:00' },
] as const
export type EnergyKey = (typeof ENERGY_CHECKINS)[number]['key']

// Input limits (match the checks in supabase/schema.sql).
export const DEEP_BLOCK_NOTE_MAX = 200
export const DEEP_BLOCK_MINUTES_MAX = 1440
export const MEAL_NOTE_MAX = 200
export const MEAL_ENTRIES_MAX = 30 // meals + snacks per day (matches the schema check)
export const RUN_MINUTES_MAX = 1440
export const RUN_KM_MAX = 999.99 // numeric(5,2)
