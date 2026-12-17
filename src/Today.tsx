import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import Header, { HeaderArrow } from './Header'
import { Choice, NumberBox, SectionLabel, friendlyError } from './ui'
import { addDays, dayInWindow, formatShort, nowTimeHHMM, todayISO } from './dates'
import { DEEP_BLOCK_MINUTES_MAX, DEEP_BLOCK_NOTE_MAX, MEAL_NOTE_MAX, MEALS_PER_DAY, RUN_KM_MAX, RUN_MINUTES_MAX, CALIBRATION_DAYS, ENERGY_CHECKINS } from './targets'
import { DAILY_COLUMNS } from './stats'
import { distanceInput, unitToKm, type DistanceUnit } from './units'

// Form values as the inputs hold them ('' = empty).
type Form = {
  wake_time: string
  meal_1_time: string
  meal_1_note: string
  meal_2_time: string
  meal_2_note: string
  meal_3_time: string
  meal_3_note: string
  snack_time: string
  snack_note: string
  deep_block_done: boolean | null
  deep_block_minutes: string
  deep_block_note: string
  energy_3pm: number | null
  energy_1030: number | null
  energy_2100: number | null
  run_distance: string // in the display unit
  run_minutes: string
}

const EMPTY: Form = {
  wake_time: '',
  meal_1_time: '',
  meal_1_note: '',
  meal_2_time: '',
  meal_2_note: '',
  meal_3_time: '',
  meal_3_note: '',
  snack_time: '',
  snack_note: '',
  deep_block_done: null,
  deep_block_minutes: '',
  deep_block_note: '',
  energy_3pm: null,
  energy_1030: null,
  energy_2100: null,
  run_distance: '',
  run_minutes: '',
}

type NoteKey = 'meal_1_note' | 'meal_2_note' | 'meal_3_note' | 'snack_note'
type Slot = { label: string; time: 'meal_1_time' | 'meal_2_time' | 'meal_3_time' | 'snack_time'; note: NoteKey }

// Fixed slots in the database (max 3 meals + 1 snack); the screen shows only the ones in use.
const MEAL_SLOTS: Slot[] = [
  { label: 'Meal 1', time: 'meal_1_time', note: 'meal_1_note' },
  { label: 'Meal 2', time: 'meal_2_time', note: 'meal_2_note' },
  { label: 'Meal 3', time: 'meal_3_time', note: 'meal_3_note' },
]
const SNACK_SLOT: Slot = { label: 'Snack', time: 'snack_time', note: 'snack_note' }

// Postgres returns "08:10:00"; the time input wants "08:10".
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '')

export default function Today({
  userId,
  startDate,
  distanceUnit,
  calibrationStart,
}: {
  userId: string
  startDate: string
  distanceUnit: DistanceUnit
  calibrationStart: string | null
}) {
  const [today, setToday] = useState(todayISO)
  const [date, setDate] = useState(today)
  const [form, setForm] = useState<Form>(EMPTY)
  const [saved, setSaved] = useState<Form>(EMPTY) // what the database holds for this date
  const [openNotes, setOpenNotes] = useState<NoteKey[]>([]) // empty notes opened with "+ note"
  const [savedRunKm, setSavedRunKm] = useState<number | null>(null) // exact stored km, so mi round-trips don't drift
  const [mealRows, setMealRows] = useState(0) // meal slots shown (0 to 3)
  const [snackRow, setSnackRow] = useState(false)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  const datePicker = useRef<HTMLInputElement>(null)
  const savedTimer = useRef<number | undefined>(undefined)

  const dirty = JSON.stringify(form) !== JSON.stringify(saved)

  // Load the row for the selected date and pre-fill the form.
  useEffect(() => {
    let cancelled = false
    setLoadState('loading')
    setSaveError('')
    supabase
      .from('daily_logs')
      .select(DAILY_COLUMNS)
      .eq('log_date', date)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          setLoadError(friendlyError(error.message))
          setLoadState('error')
          return
        }
        // Without generated DB types supabase-js can't infer the row shape.
        const row = data as Record<string, any> | null
        const loaded: Form = row
          ? {
              wake_time: hhmm(row.wake_time),
              meal_1_time: hhmm(row.meal_1_time),
              meal_1_note: row.meal_1_note ?? '',
              meal_2_time: hhmm(row.meal_2_time),
              meal_2_note: row.meal_2_note ?? '',
              meal_3_time: hhmm(row.meal_3_time),
              meal_3_note: row.meal_3_note ?? '',
              snack_time: hhmm(row.snack_time),
              snack_note: row.snack_note ?? '',
              deep_block_done: row.deep_block_done,
              deep_block_minutes: row.deep_block_minutes == null ? '' : String(row.deep_block_minutes),
              deep_block_note: row.deep_block_note ?? '',
              energy_3pm: row.energy_3pm,
              energy_1030: row.energy_1030,
              energy_2100: row.energy_2100,
              run_distance: row.run_km == null ? '' : distanceInput(Number(row.run_km), distanceUnit),
              run_minutes: row.run_minutes == null ? '' : String(row.run_minutes),
            }
          : EMPTY
        setSavedRunKm(row?.run_km == null ? null : Number(row.run_km))
        setForm(loaded)
        setSaved(loaded)
        setOpenNotes([])
        // Show every slot up to the last one with something in it.
        setMealRows(MEAL_SLOTS.reduce((n, s, i) => (loaded[s.time] || loaded[s.note] ? i + 1 : n), 0))
        setSnackRow(Boolean(loaded.snack_time || loaded.snack_note))
        setLoadState('ready')
      })
    return () => {
      cancelled = true
    }
  }, [date, reloadKey, distanceUnit])

  // If the app is reopened on a new day, move "today" forward (unless you're mid-edit).
  const todayRef = useRef(today)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== 'visible') return
      const now = todayISO()
      const prev = todayRef.current
      if (now === prev) return
      todayRef.current = now
      setToday(now)
      if (!dirtyRef.current) setDate((d) => (d === prev ? now : d))
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  useEffect(() => () => window.clearTimeout(savedTimer.current), [])

  // If the program start date is moved later in Settings, don't sit on a day before it.
  useEffect(() => {
    setDate((d) => (d < startDate ? (startDate > today ? today : startDate) : d))
  }, [startDate, today])

  function goTo(next: string) {
    if (!next || next === date || next < startDate || next > today || saving) return
    if (dirty && !window.confirm('Discard unsaved changes for this day?')) return
    setJustSaved(false)
    setDate(next)
  }

  function openDatePicker() {
    const input = datePicker.current
    if (!input) return
    try {
      input.showPicker()
    } catch {
      input.focus()
    }
  }

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setJustSaved(false)
  }

  // New meal gets the current time when logging today; for past days you pick the time.
  function addMeal() {
    if (mealRows >= MEAL_SLOTS.length) return
    set(MEAL_SLOTS[mealRows].time, date === today ? nowTimeHHMM() : '')
    setMealRows(mealRows + 1)
  }

  // Remove a meal and move later meals up, so slots stay in order with no gaps.
  function removeMeal(index: number) {
    setForm((f) => {
      const next = { ...f }
      for (let i = index; i < MEAL_SLOTS.length; i++) {
        const from = MEAL_SLOTS[i + 1]
        next[MEAL_SLOTS[i].time] = from ? f[from.time] : ''
        next[MEAL_SLOTS[i].note] = from ? f[from.note] : ''
      }
      return next
    })
    setOpenNotes((n) => n.filter((k) => k === 'snack_note'))
    setMealRows((r) => r - 1)
    setJustSaved(false)
  }

  function addSnack() {
    set('snack_time', date === today ? nowTimeHHMM() : '')
    setSnackRow(true)
  }

  function removeSnack() {
    setForm((f) => ({ ...f, snack_time: '', snack_note: '' }))
    setOpenNotes((n) => n.filter((k) => k !== 'snack_note'))
    setSnackRow(false)
    setJustSaved(false)
  }

  async function save() {
    const deepYes = form.deep_block_done === true
    const deepNote = form.deep_block_note.trim()
    if (deepYes && !deepNote) {
      setSaveError('Add a line on what you built, or set deep block to No.')
      return
    }
    let minutes: number | null = null
    if (deepYes && form.deep_block_minutes.trim() !== '') {
      minutes = Number(form.deep_block_minutes)
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > DEEP_BLOCK_MINUTES_MAX) {
        setSaveError(`Deep block minutes must be a whole number from 1 to ${DEEP_BLOCK_MINUTES_MAX}.`)
        return
      }
    }
    const note = (v: string) => v.trim() || null

    // Run distance: typed in km or mi, stored in km. Unchanged value keeps the exact stored km.
    let runKm: number | null = null
    const dist = form.run_distance.trim().replace(',', '.')
    if (dist !== '') {
      if (form.run_distance === saved.run_distance && savedRunKm != null) {
        runKm = savedRunKm
      } else {
        const n = Number(dist)
        runKm = Math.round(unitToKm(n, distanceUnit) * 100) / 100
        if (!Number.isFinite(n) || n <= 0 || runKm <= 0 || runKm > RUN_KM_MAX) {
          setSaveError(`Run distance must be a number above 0 ${distanceUnit}.`)
          return
        }
      }
    }
    let runMinutes: number | null = null
    if (form.run_minutes.trim() !== '') {
      runMinutes = Number(form.run_minutes)
      if (!Number.isInteger(runMinutes) || runMinutes < 1 || runMinutes > RUN_MINUTES_MAX) {
        setSaveError(`Run minutes must be a whole number from 1 to ${RUN_MINUTES_MAX}.`)
        return
      }
    }

    setSaving(true)
    setSaveError('')
    const row = {
      user_id: userId,
      log_date: date,
      wake_time: form.wake_time || null,
      meal_1_time: form.meal_1_time || null,
      meal_1_note: note(form.meal_1_note),
      meal_2_time: form.meal_2_time || null,
      meal_2_note: note(form.meal_2_note),
      meal_3_time: form.meal_3_time || null,
      meal_3_note: note(form.meal_3_note),
      snack_time: form.snack_time || null,
      snack_note: note(form.snack_note),
      deep_block_done: form.deep_block_done,
      // Minutes and note only belong to a "Yes" deep block.
      deep_block_minutes: minutes,
      deep_block_note: deepYes ? deepNote : null,
      energy_3pm: form.energy_3pm,
      energy_1030: form.energy_1030,
      energy_2100: form.energy_2100,
      run_km: runKm,
      run_minutes: runMinutes,
    }
    const { error } = await supabase.from('daily_logs').upsert(row, { onConflict: 'user_id,log_date' })
    setSaving(false)
    if (error) {
      setSaveError(`Not saved: ${friendlyError(error.message)}`)
      return
    }
    // Mirror exactly what was stored so "unsaved changes" resets.
    const stored: Form = {
      ...form,
      meal_1_note: row.meal_1_note ?? '',
      meal_2_note: row.meal_2_note ?? '',
      meal_3_note: row.meal_3_note ?? '',
      snack_note: row.snack_note ?? '',
      deep_block_minutes: minutes == null ? '' : String(minutes),
      deep_block_note: row.deep_block_note ?? '',
      run_distance: runKm == null ? '' : distanceInput(runKm, distanceUnit),
      run_minutes: runMinutes == null ? '' : String(runMinutes),
    }
    setSavedRunKm(runKm)
    setForm(stored)
    setSaved(stored)
    setJustSaved(true)
    window.clearTimeout(savedTimer.current)
    savedTimer.current = window.setTimeout(() => setJustSaved(false), 2000)
  }

  const mealCount = [form.meal_1_time, form.meal_2_time, form.meal_3_time].filter(Boolean).length
  const isToday = date === today
  // During the calibration window show all three check-ins; otherwise just 3pm
  // (plus any extra check-in that already has a value, so it is never hidden while set).
  const calibrationDay = dayInWindow(date, calibrationStart, CALIBRATION_DAYS)
  const energyRows = ENERGY_CHECKINS.filter((c) => c.key === 'energy_3pm' || calibrationDay != null || form[c.key] != null)

  return (
    <>
      <Header>
        <HeaderArrow direction="prev" label="Previous day" disabled={date <= startDate} onClick={() => goTo(addDays(date, -1))} />
        <div className="relative">
          <button type="button" onClick={openDatePicker} className="h-9 rounded-full px-3 active:bg-white/70">
            <span className="font-semibold">{isToday ? 'Today' : formatShort(date)}</span>
            {isToday && <span className="text-zinc-500"> · {formatShort(date)}</span>}
          </button>
          <input
            ref={datePicker}
            type="date"
            tabIndex={-1}
            aria-hidden
            min={startDate}
            max={today}
            value={date}
            onChange={(e) => goTo(e.target.value)}
            className="pointer-events-none absolute inset-0 opacity-0"
          />
        </div>
        <HeaderArrow direction="next" label="Next day" disabled={date >= today} onClick={() => goTo(addDays(date, 1))} />
      </Header>

      {loadState === 'error' ? (
        <div className="glass rounded-3xl p-5">
          <p className="mb-4 text-red-700">Could not load this day: {loadError}</p>
          <button onClick={() => setReloadKey((k) => k + 1)} className="glass-btn h-12 w-full rounded-2xl font-medium">
            Retry
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <fieldset
            disabled={loadState !== 'ready' || saving}
            className={`flex flex-col gap-3 transition-opacity ${loadState === 'loading' ? 'opacity-50' : ''}`}
          >
            <section className="glass rounded-3xl p-3">
              <TimeRow label="Wake" value={form.wake_time} onChange={(v) => set('wake_time', v)} />
            </section>

            <section className="glass flex items-center gap-2 rounded-3xl p-3">
              <span className="min-w-0 flex-1 px-1">
                <SectionLabel>Morning run</SectionLabel>
              </span>
              <NumberBox
                label={`Run distance in ${distanceUnit}`}
                value={form.run_distance}
                onChange={(v) => set('run_distance', v)}
                suffix={distanceUnit}
                decimal
                width="w-28"
              />
              <NumberBox
                label="Run duration in minutes"
                value={form.run_minutes}
                onChange={(v) => set('run_minutes', v)}
                suffix="min"
                width="w-24"
              />
            </section>

            <section className="glass flex flex-col gap-2 rounded-3xl p-3">
              <div className="flex items-baseline justify-between px-1">
                <SectionLabel>Meals</SectionLabel>
                <span className="text-sm text-zinc-500">
                  {mealCount}/{MEALS_PER_DAY}
                </span>
              </div>
              {MEAL_SLOTS.slice(0, mealRows).map((slot, i) => (
                <MealRow
                  key={slot.time}
                  slot={slot}
                  form={form}
                  noteOpen={openNotes.includes(slot.note)}
                  onChange={set}
                  onOpenNote={() => setOpenNotes((n) => [...n, slot.note])}
                  onRemove={() => removeMeal(i)}
                />
              ))}
              {snackRow && (
                <MealRow
                  slot={SNACK_SLOT}
                  form={form}
                  noteOpen={openNotes.includes('snack_note')}
                  onChange={set}
                  onOpenNote={() => setOpenNotes((n) => [...n, 'snack_note'])}
                  onRemove={removeSnack}
                />
              )}
              {(mealRows < MEAL_SLOTS.length || !snackRow) && (
                <div className="flex gap-2">
                  {mealRows < MEAL_SLOTS.length && (
                    <button type="button" onClick={addMeal} className="glass-btn h-11 flex-1 rounded-xl text-sm font-medium">
                      + Meal
                    </button>
                  )}
                  {!snackRow && (
                    <button type="button" onClick={addSnack} className="glass-btn h-11 flex-1 rounded-xl text-sm font-medium">
                      + Snack
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="glass flex flex-col gap-2 rounded-3xl p-3">
              <div className="flex items-center gap-2">
                <span className="flex-1 px-1">
                  <SectionLabel>Deep block</SectionLabel>
                </span>
                <Choice
                  selected={form.deep_block_done === true}
                  onClick={() => set('deep_block_done', form.deep_block_done === true ? null : true)}
                >
                  Yes
                </Choice>
                <Choice
                  selected={form.deep_block_done === false}
                  onClick={() => set('deep_block_done', form.deep_block_done === false ? null : false)}
                >
                  No
                </Choice>
              </div>
              {form.deep_block_done === true && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label="What you built"
                      maxLength={DEEP_BLOCK_NOTE_MAX}
                      placeholder="What did you build?"
                      value={form.deep_block_note}
                      onChange={(e) => set('deep_block_note', e.target.value)}
                      className="glass-input h-11 min-w-0 flex-1 rounded-xl px-3 text-base"
                    />
                    <label className="glass-input flex h-11 w-24 shrink-0 items-center rounded-xl pr-3">
                      <input
                        type="number"
                        inputMode="numeric"
                        aria-label="Deep block minutes"
                        min={1}
                        max={DEEP_BLOCK_MINUTES_MAX}
                        step={1}
                        placeholder="0"
                        value={form.deep_block_minutes}
                        onChange={(e) => set('deep_block_minutes', e.target.value)}
                        className="h-full w-full min-w-0 bg-transparent pl-3 text-right text-base outline-none"
                      />
                      <span className="pl-1 text-sm text-zinc-500">min</span>
                    </label>
                  </div>
                  {form.deep_block_note.length > DEEP_BLOCK_NOTE_MAX - 40 && (
                    <span className="px-1 text-xs text-zinc-500">
                      {form.deep_block_note.length}/{DEEP_BLOCK_NOTE_MAX}
                    </span>
                  )}
                </div>
              )}
            </section>

            {energyRows.length === 1 ? (
              <section className="glass flex flex-col gap-2 rounded-3xl p-3">
                <span className="px-1">
                  <SectionLabel>Energy at 3pm</SectionLabel>
                </span>
                <EnergyButtons value={form.energy_3pm} onChange={(v) => set('energy_3pm', v)} />
              </section>
            ) : (
              <section className="glass flex flex-col gap-2 rounded-3xl p-3">
                <div className="flex items-baseline justify-between px-1">
                  <SectionLabel>Energy</SectionLabel>
                  {calibrationDay && (
                    <span className="text-xs text-zinc-500">
                      Calibration day {calibrationDay}/{CALIBRATION_DAYS}
                    </span>
                  )}
                </div>
                {energyRows.map((c) => (
                  <div key={c.key} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 px-1 text-sm text-zinc-600">{c.label}</span>
                    <div className="flex-1">
                      <EnergyButtons value={form[c.key]} onChange={(v) => set(c.key, v)} />
                    </div>
                  </div>
                ))}
              </section>
            )}

            <button type="submit" className="glass-btn-primary h-12 rounded-2xl font-medium">
              {saving ? 'Saving…' : justSaved ? 'Saved ✓' : 'Save'}
            </button>
            {saveError && <p className="px-1 text-sm text-red-700">{saveError}</p>}
            {!saveError && dirty && !saving && <p className="px-1 text-center text-xs text-zinc-500">Unsaved changes</p>}
          </fieldset>
        </form>
      )}
    </>
  )
}

// One meal or snack: label (tap for "+ note"), time, remove; note line underneath once used.
function MealRow({
  slot,
  form,
  noteOpen,
  onChange,
  onOpenNote,
  onRemove,
}: {
  slot: Slot
  form: Form
  noteOpen: boolean
  onChange: (key: Slot['time'] | NoteKey, value: string) => void
  onOpenNote: () => void
  onRemove: () => void
}) {
  const note = form[slot.note]
  const noteShown = noteOpen || note !== ''
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        {noteShown ? (
          <span className="w-16 shrink-0 px-1 text-sm text-zinc-600">{slot.label}</span>
        ) : (
          <button
            type="button"
            onClick={onOpenNote}
            aria-label={`${slot.label}: add what you ate`}
            className="flex h-11 w-16 shrink-0 flex-col items-start justify-center rounded-xl px-1 text-left active:bg-white/50"
          >
            <span className="text-sm leading-tight text-zinc-600">{slot.label}</span>
            <span className="text-xs leading-tight text-zinc-400">+ note</span>
          </button>
        )}
        <input
          type="time"
          aria-label={`${slot.label} time`}
          value={form[slot.time]}
          onChange={(e) => onChange(slot.time, e.target.value)}
          className="glass-input h-11 min-w-0 flex-1 appearance-none rounded-xl px-3 text-base"
        />
        <button
          type="button"
          aria-label={`Remove ${slot.label}`}
          onClick={onRemove}
          className="glass-btn h-11 w-11 shrink-0 rounded-xl text-lg text-zinc-600"
        >
          ×
        </button>
      </div>
      {noteShown && (
        <input
          type="text"
          aria-label={`What you ate for ${slot.label}`}
          maxLength={MEAL_NOTE_MAX}
          placeholder="What did you eat?"
          // Focus only when just opened by tap, not when a saved note loads.
          autoFocus={note === ''}
          value={note}
          onChange={(e) => onChange(slot.note, e.target.value)}
          className="glass-input ml-[4.5rem] h-10 rounded-xl px-3 text-base"
        />
      )}
    </div>
  )
}

// Five buttons 1–5. Tapping the selected one again clears it.
function EnergyButtons({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <Choice key={n} wide selected={value === n} onClick={() => onChange(value === n ? null : n)}>
          {n}
        </Choice>
      ))}
    </div>
  )
}

// Wake time: label, time input, Now and clear.
function TimeRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 px-1 text-sm text-zinc-600">{label}</span>
      <input
        type="time"
        aria-label={`${label} time`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="glass-input h-11 min-w-0 flex-1 appearance-none rounded-xl px-3 text-base"
      />
      <button
        type="button"
        onClick={() => onChange(nowTimeHHMM())}
        className="glass-btn h-11 shrink-0 rounded-xl px-3 text-sm font-medium"
      >
        Now
      </button>
      <button
        type="button"
        aria-label={`Clear ${label} time`}
        disabled={!value}
        onClick={() => onChange('')}
        className="glass-btn h-11 w-11 shrink-0 rounded-xl text-lg text-zinc-600"
      >
        ×
      </button>
    </div>
  )
}
