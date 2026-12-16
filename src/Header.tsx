import type { ReactNode } from 'react'

// Floating glass pill, centred at the top. Each screen fills it with its own title or selector.
export default function Header({ children }: { children: ReactNode }) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-10 flex justify-center px-4">
      <div className="glass pointer-events-auto flex h-12 items-center gap-1 rounded-full px-1.5">{children}</div>
    </header>
  )
}

export function HeaderTitle({ children }: { children: ReactNode }) {
  return <span className="px-4 font-semibold">{children}</span>
}

// Round arrow button for previous/next inside the header pill.
export function HeaderArrow({
  direction,
  disabled,
  onClick,
  label,
}: {
  direction: 'prev' | 'next'
  disabled?: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-zinc-700 active:bg-white/70 disabled:opacity-25"
    >
      {direction === 'prev' ? '‹' : '›'}
    </button>
  )
}
