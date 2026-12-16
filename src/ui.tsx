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

export function friendlyError(message: string) {
  return /fetch|network/i.test(message) ? 'No connection. Check your internet and try again.' : message
}
