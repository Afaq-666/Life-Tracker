import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import Header, { HeaderArrow } from './Header'
import { Choice, SectionLabel, friendlyError } from './ui'
import { addDays, formatShort, todayISO } from './dates'
import { CALIBRATION_DAYS, ENERGY_CHECKINS } from './targets'
import { formatTime, type AppSettings } from './units'

// Opened from the Analytics footer. Units only change display; data is stored in kg / 24h.
export default function Settings({
  userId,
  settings,
  onSaved,
  onClose,
}: {
  userId: string
  settings: AppSettings
  onSaved: (s: AppSettings) => void
  onClose: () => void
}) {
  const [form, setForm] = useState<AppSettings>(settings)
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [error, setError] = useState('')
  const savedTimer = useRef<number | undefined>(undefined)
  const today = todayISO()
  const dirty = JSON.stringify(form) !== JSON.stringify(settings)

  useEffect(() => () => window.clearTimeout(savedTimer.current), [])

  function set<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setJustSaved(false)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.program_start_date) {
      setError('Pick a program start date.')
      return
    }
    setSaving(true)
    setError('')
    const { error } = await supabase
      .from('settings')
      .update({
        program_start_date: form.program_start_date,
        weight_unit: form.weight_unit,
        distance_unit: form.distance_unit,
        time_format: form.time_format,
        calibration_start: form.calibration_start,
      })
      .eq('user_id', userId)
    setSaving(false)
    if (error) {
      setError(`Not saved: ${friendlyError(error.message)}`)
      return
    }
    onSaved(form)
    setJustSaved(true)
    window.clearTimeout(savedTimer.current)
    savedTimer.current = window.setTimeout(() => setJustSaved(false), 2000)
  }

  function close() {
    if (dirty && !window.confirm('Discard unsaved settings?')) return
    onClose()
  }

  return (
    <>
      <Header>
        <HeaderArrow direction="prev" label="Back to Analytics" onClick={close} />
        <span className="pr-4 pl-1 font-semibold">Settings</span>
      </Header>

      <form onSubmit={handleSubmit}>
        <fieldset disabled={saving} className="flex flex-col gap-3">
          <section className="glass flex flex-col gap-2 rounded-3xl p-3">
            <label className="flex flex-col gap-1.5 px-1">
              <SectionLabel>Program start date</SectionLabel>
              <input
                type="date"
                required
                max={today}
                value={form.program_start_date}
                onChange={(e) => set('program_start_date', e.target.value)}
                className="glass-input h-11 rounded-xl px-3 text-base"
              />
              <span className="text-xs text-zinc-500">Week 1 is the week (Mon to Sun) containing this date.</span>
            </label>
          </section>

          <section className="glass flex items-center gap-2 rounded-3xl p-3">
            <span className="flex-1 px-1">
              <SectionLabel>Weight</SectionLabel>
            </span>
            <Choice selected={form.weight_unit === 'kg'} onClick={() => set('weight_unit', 'kg')}>
              kg
            </Choice>
            <Choice selected={form.weight_unit === 'lb'} onClick={() => set('weight_unit', 'lb')}>
              lb
            </Choice>
          </section>

          <section className="glass flex flex-col gap-1.5 rounded-3xl p-3">
            <span className="px-1">
              <SectionLabel>Energy calibration</SectionLabel>
            </span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="Calibration start date"
                min={form.program_start_date}
                value={form.calibration_start ?? ''}
                onChange={(e) => set('calibration_start', e.target.value || null)}
                className="glass-input h-11 min-w-0 flex-1 rounded-xl px-3 text-base"
              />
              {form.calibration_start ? (
                <button
                  type="button"
                  onClick={() => set('calibration_start', null)}
                  className="glass-btn h-11 shrink-0 rounded-xl px-3 text-sm font-medium"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => set('calibration_start', today)}
                  className="glass-btn h-11 shrink-0 rounded-xl px-3 text-sm font-medium"
                >
                  Start today
                </button>
              )}
            </div>
            <span className="px-1 text-xs text-zinc-500">
              {form.calibration_start
                ? `${CALIBRATION_DAYS} days, ${formatShort(form.calibration_start)} to ${formatShort(addDays(form.calibration_start, CALIBRATION_DAYS - 1))}. `
                : `${CALIBRATION_DAYS} days from the date you pick. `}
              Rate energy 1–5 at {ENERGY_CHECKINS.map((c) => c.label).join(', ')} on Today.
            </span>
          </section>

          <section className="glass flex items-center gap-2 rounded-3xl p-3">
            <span className="flex-1 px-1">
              <SectionLabel>Run distance</SectionLabel>
            </span>
            <Choice selected={form.distance_unit === 'km'} onClick={() => set('distance_unit', 'km')}>
              km
            </Choice>
            <Choice selected={form.distance_unit === 'mi'} onClick={() => set('distance_unit', 'mi')}>
              mi
            </Choice>
          </section>

          <section className="glass flex items-center gap-2 rounded-3xl p-3">
            <span className="flex-1 px-1">
              <SectionLabel>Time</SectionLabel>
            </span>
            <Choice selected={form.time_format === '24h'} onClick={() => set('time_format', '24h')}>
              {formatTime('20:30', '24h')}
            </Choice>
            <Choice selected={form.time_format === '12h'} onClick={() => set('time_format', '12h')}>
              {formatTime('20:30', '12h')}
            </Choice>
          </section>

          <p className="px-1 text-xs text-zinc-500">
            Units change only what you see. Data is always saved in kg, km and 24-hour time, and the export uses those too.
            Time pickers follow your phone's own clock setting.
          </p>

          <button type="submit" className="glass-btn-primary h-12 rounded-2xl font-medium">
            {saving ? 'Saving…' : justSaved ? 'Saved ✓' : 'Save'}
          </button>
          {error && <p className="px-1 text-sm text-red-700">{error}</p>}
        </fieldset>
      </form>
    </>
  )
}
