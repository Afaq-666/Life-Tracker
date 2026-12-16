import { useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import { todayISO } from './dates'

// Shown on first login when there is no settings row yet.
export default function StartDateSetup({ onSaved }: { onSaved: (startDate: string) => void }) {
  const today = todayISO()
  const [startDate, setStartDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!startDate) return
    setBusy(true)
    setError('')
    // user_id defaults to auth.uid() in the database.
    const { error } = await supabase.from('settings').insert({ program_start_date: startDate })
    setBusy(false)
    if (error) {
      setError(`Could not save: ${error.message}`)
      return
    }
    onSaved(startDate)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-5">
      <form onSubmit={handleSubmit} className="glass flex flex-col gap-4 rounded-3xl p-6">
        <label className="flex flex-col gap-1.5">
          <span className="text-lg font-semibold">Program start date</span>
          <input
            type="date"
            required
            max={today}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="glass-input h-12 rounded-2xl px-4 text-base"
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy || !startDate}
          className="glass-btn-primary mt-1 h-12 rounded-2xl font-medium"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>
    </main>
  )
}
