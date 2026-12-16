// All targets in one place. Change here, not in components.

export const WAKE_WINDOW_START = '07:00'
export const WAKE_WINDOW_END = '09:00' // inclusive
export const WAKE_TARGET_FROM_WEEK = 3

export const MEALS_PER_DAY = 3
export const MIN_THREE_MEAL_DAYS_PER_WEEK = 6

// Input limits (match the checks in supabase/schema.sql).
export const DEEP_BLOCK_NOTE_MAX = 200
export const DEEP_BLOCK_MINUTES_MAX = 1440
export const MEAL_NOTE_MAX = 200
export const RUN_MINUTES_MAX = 1440
export const RUN_KM_MAX = 999.99 // numeric(5,2)
