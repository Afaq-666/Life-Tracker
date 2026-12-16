import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Vite bakes these in at build time. If a deploy was built without them, App shows
// a clear message instead of a blank page (createClient would throw on an empty URL).
export const isConfigured = Boolean(url && anonKey)

// Session is kept in localStorage, so login on the phone happens once.
export const supabase = createClient(
  isConfigured ? url : 'https://not-configured.invalid',
  isConfigured ? anonKey : 'not-configured',
)
