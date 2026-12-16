// The five charts from spec 8.2. One series each, no animation, gaps for missing data.
import type { ReactElement, ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fromMinutes, toMinutes } from './stats'
import { WAKE_WINDOW_END, WAKE_WINDOW_START } from './targets'
import { formatTime, type TimeFormat, type WeightUnit } from './units'

// Neutral glass palette: one dark ink for data, quiet grid and axis text.
const INK = '#27272a' // zinc-800
const MUTED = '#71717a' // zinc-500
const GRID = 'rgba(24, 24, 27, 0.08)'
const BAND = '#a1a1aa' // zinc-400, used at low opacity for the wake window

export type DayPoint = {
  date: string
  label: string // "14 Dec"
  wake: number | null // minutes after midnight
  meals: number | null
  energy: number | null
}

export type WeekPoint = {
  label: string // "W1"
  range: string // "Mon 14 Dec to Sun 20 Dec"
  weight: number | null // in the display unit
  apps: number | null
}

const axisTick = { fontSize: 12, fill: MUTED }
const axisProps = { axisLine: false, tickLine: false, tick: axisTick } as const
const tooltipStyle = {
  contentStyle: {
    background: 'rgba(255,255,255,0.92)',
    border: '1px solid rgba(255,255,255,0.9)',
    borderRadius: 12,
    boxShadow: '0 6px 20px rgba(24,24,27,0.12)',
    fontSize: 13,
    color: INK,
  },
  labelStyle: { color: MUTED, marginBottom: 2 },
  cursor: { stroke: 'rgba(24,24,27,0.2)', strokeWidth: 1 },
}
const lineProps = {
  type: 'linear',
  stroke: INK,
  strokeWidth: 2,
  dot: { r: 3.5, fill: INK, strokeWidth: 0 },
  activeDot: { r: 5, fill: INK, stroke: '#fff', strokeWidth: 2 },
  connectNulls: false, // missing days are gaps, not zero
  isAnimationActive: false,
} as const
const barProps = { fill: INK, radius: [4, 4, 0, 0] as [number, number, number, number], maxBarSize: 18, isAnimationActive: false }

function ChartCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="glass rounded-3xl p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-zinc-700">{title}</h3>
        {note && <span className="text-xs text-zinc-500">{note}</span>}
      </div>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          {children as ReactElement}
        </ResponsiveContainer>
      </div>
    </section>
  )
}

export function WakeChart({ data, timeFormat }: { data: DayPoint[]; timeFormat: TimeFormat }) {
  const lo = toMinutes(WAKE_WINDOW_START)
  const hi = toMinutes(WAKE_WINDOW_END)
  const values = data.map((d) => d.wake).filter((v): v is number => v != null)
  // Always show the target band, plus an hour of room around the data.
  const min = Math.floor((Math.min(lo, ...values) - 30) / 60) * 60
  const max = Math.ceil((Math.max(hi, ...values) + 30) / 60) * 60
  const step = max - min > 6 * 60 ? 120 : 60
  const ticks: number[] = []
  for (let t = min; t <= max; t += step) ticks.push(t)
  const fmt = (v: number) => formatTime(fromMinutes(v), timeFormat)

  return (
    <ChartCard title="Wake time" note={`band ${fmt(lo)}–${fmt(hi)}`}>
      <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <ReferenceArea y1={lo} y2={hi} fill={BAND} fillOpacity={0.22} stroke="none" ifOverflow="extendDomain" />
        <XAxis dataKey="label" {...axisProps} minTickGap={16} />
        <YAxis
          {...axisProps}
          domain={[min, max]}
          ticks={ticks}
          tickFormatter={fmt}
          width={timeFormat === '12h' ? 62 : 44}
        />
        <Tooltip {...tooltipStyle} formatter={(v) => [fmt(Number(v)), 'Woke']} />
        <Line dataKey="wake" {...lineProps} />
      </LineChart>
    </ChartCard>
  )
}

export function MealsChart({ data }: { data: DayPoint[] }) {
  return (
    <ChartCard title="Meals per day">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...axisProps} minTickGap={16} />
        <YAxis {...axisProps} domain={[0, 3]} ticks={[0, 1, 2, 3]} allowDecimals={false} width={28} />
        <Tooltip {...tooltipStyle} cursor={{ fill: 'rgba(24,24,27,0.05)' }} formatter={(v) => [String(v), 'Meals']} />
        <Bar dataKey="meals" {...barProps} />
      </BarChart>
    </ChartCard>
  )
}

export function EnergyChart({ data }: { data: DayPoint[] }) {
  return (
    <ChartCard title="Energy at 3pm">
      <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...axisProps} minTickGap={16} />
        <YAxis {...axisProps} domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} allowDecimals={false} width={28} />
        <Tooltip {...tooltipStyle} formatter={(v) => [String(v), 'Energy']} />
        <Line dataKey="energy" {...lineProps} />
      </LineChart>
    </ChartCard>
  )
}

const weekLabel = (_: unknown, payload: readonly { payload?: WeekPoint }[]) => {
  const p = payload?.[0]?.payload
  return p ? `${p.label} · ${p.range}` : ''
}

export function WeightChart({ data, unit }: { data: WeekPoint[]; unit: WeightUnit }) {
  return (
    <ChartCard title="Weight per week" note={unit}>
      <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis
          {...axisProps}
          domain={[(lo: number) => Math.floor(lo - 1), (hi: number) => Math.ceil(hi + 1)]}
          allowDecimals={false}
          width={40}
        />
        <Tooltip {...tooltipStyle} labelFormatter={weekLabel} formatter={(v) => [`${Number(v).toFixed(1)} ${unit}`, 'Weight']} />
        <Line dataKey="weight" {...lineProps} dot={{ r: 4, fill: INK, strokeWidth: 0 }} />
      </LineChart>
    </ChartCard>
  )
}

export function AppsChart({ data }: { data: WeekPoint[] }) {
  return (
    <ChartCard title="Job applications per week">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis {...axisProps} allowDecimals={false} width={32} />
        <Tooltip
          {...tooltipStyle}
          cursor={{ fill: 'rgba(24,24,27,0.05)' }}
          labelFormatter={weekLabel}
          formatter={(v) => [String(v), 'Applications']}
        />
        <Bar dataKey="apps" {...barProps} maxBarSize={28} />
      </BarChart>
    </ChartCard>
  )
}
