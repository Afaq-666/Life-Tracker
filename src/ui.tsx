import type { ReactNode } from 'react'

// Small shared pieces used by several screens.

export function SectionLabel({ children }: { children: ReactNode }) {
  return <span className="text-sm font-medium text-zinc-700">{children}</span>
}

// Toggle button: dark glass when selected, light glass otherwise.
export function Choice({
  selected,
  onClick,
  wide,
  children,
}: {
  selected: boolean
  onClick: () => void
  wide?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`h-11 rounded-xl font-medium ${wide ? 'w-full' : 'min-w-16 px-3'} ${selected ? 'glass-btn-primary' : 'glass-btn'}`}
    >
      {children}
    </button>
  )
}

// Small number input with a unit after it, e.g. [ 58.4 kg ]. Text input so "58,4" is accepted.
export function NumberBox({
  label,
  value,
  onChange,
  suffix,
  decimal,
  width = 'w-32',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  suffix?: string
  decimal?: boolean
  width?: string
}) {
  return (
    <label className={`glass-input flex h-11 shrink-0 items-center rounded-xl pr-3 ${width}`}>
      <input
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        aria-label={label}
        placeholder="0"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full w-full min-w-0 bg-transparent pl-3 text-right text-base outline-none"
      />
      {suffix && <span className="pl-1 text-sm text-zinc-500">{suffix}</span>}
    </label>
  )
}

export function friendlyError(message: string) {
  return /fetch|network/i.test(message) ? 'No connection. Check your internet and try again.' : message
}
