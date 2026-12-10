import { useEffect, useRef, useState } from 'react'
import { num, shortMoney } from '../lib/format'

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (w && w > 0) setWidth(w)
    })
    ro.observe(el)
    setWidth(el.clientWidth || 600)
    return () => ro.disconnect()
  }, [])
  return { ref, width }
}

function polar(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

/* -------------------------------- Area chart ------------------------------- */

export function AreaChart({
  data,
  height = 220,
  color = '#4f46e5',
  labelEvery = 1,
}: {
  data: { label: string; value: number }[]
  height?: number
  color?: string
  labelEvery?: number
}) {
  const { ref, width } = useWidth<HTMLDivElement>()
  const pad = { top: 18, right: 12, bottom: 28, left: 12 }
  const w = Math.max(width, 260)
  const innerW = w - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const max = Math.max(1, ...data.map((d) => d.value))
  const stepX = data.length > 1 ? innerW / (data.length - 1) : innerW
  const points = data.map((d, i) => ({
    x: pad.left + i * stepX,
    y: pad.top + innerH - (d.value / max) * innerH,
    ...d,
  }))

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L${points[points.length - 1]?.x ?? pad.left},${pad.top + innerH} L${pad.left},${pad.top + innerH} Z`
  const id = `grad-${color.replace('#', '')}`

  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} className="h-auto max-w-full" role="img" aria-label="نمودار روند">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <line
            key={t}
            x1={pad.left}
            x2={w - pad.right}
            y1={pad.top + innerH * t}
            y2={pad.top + innerH * t}
            stroke="#eef1f6"
            strokeWidth={1}
          />
        ))}
        <path d={area} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={`${p.label}-${i}`}>
            <circle cx={p.x} cy={p.y} r={3.5} fill="#fff" stroke={color} strokeWidth={2} />
            {i % labelEvery === 0 && (
              <text x={p.x} y={height - 8} textAnchor="middle" fontSize={10.5} fill="#94a3b8" direction="rtl">
                {p.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

/* ------------------------------- Bar chart -------------------------------- */

export function BarChart({
  data,
  height = 220,
  color = '#6366f1',
  horizontal = false,
}: {
  data: { label: string; value: number }[]
  height?: number
  color?: string
  horizontal?: boolean
}) {
  const { ref, width } = useWidth<HTMLDivElement>()
  const w = Math.max(width, 240)
  const max = Math.max(1, ...data.map((d) => d.value))

  if (horizontal) {
    return (
      <div ref={ref} className="flex w-full min-w-0 flex-col gap-3 py-1">
        {data.map((d) => (
          <div key={d.label} className="flex items-center gap-3">
            <span className="w-24 shrink-0 truncate text-xs text-slate-600 sm:w-32">{d.label}</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, backgroundColor: color }} />
            </div>
            <span className="w-16 shrink-0 text-left text-[11px] font-medium text-slate-500 sm:w-20">{shortMoney(d.value)}</span>
          </div>
        ))}
      </div>
    )
  }

  const pad = { top: 14, bottom: 30, left: 10, right: 10 }
  const innerH = height - pad.top - pad.bottom
  const gap = 10
  const barW = Math.max(6, Math.min(38, w / Math.max(data.length, 1) - gap))

  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} className="h-auto max-w-full" role="img" aria-label="نمودار ستونی">
        {data.map((d, i) => {
          const slot = (w - pad.left - pad.right) / Math.max(data.length, 1)
          const x = pad.left + slot * i + (slot - barW) / 2
          const h = Math.max(2, (d.value / max) * innerH)
          return (
            <g key={`${d.label}-${i}`}>
              <rect x={x} y={pad.top + innerH - h} width={barW} height={h} rx={5} fill={color} opacity={0.85} />
              <text x={x + barW / 2} y={height - 10} textAnchor="middle" fontSize={10.5} fill="#94a3b8" direction="rtl">
                {d.label}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/* --------------------------------- Donut ---------------------------------- */

export function Donut({
  data,
  size = 148,
  thickness = 16,
  centerLabel,
  centerValue,
}: {
  data: { label: string; value: number; color: string }[]
  size?: number
  thickness?: number
  centerLabel?: string
  centerValue?: string
}) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1
  const r = (size - thickness) / 2
  const c = size / 2
  let angle = 0

  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label="نمودار دایره‌ای">
          <circle cx={c} cy={c} r={r} fill="none" stroke="#f1f5f9" strokeWidth={thickness} />
          {data.map((d) => {
            const sweep = (d.value / total) * 360
            const start = polar(c, c, r, angle)
            const end = polar(c, c, r, angle + Math.min(sweep, 359.99))
            const large = sweep > 180 ? 1 : 0
            const path = `M ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y}`
            angle += sweep
            return <path key={d.label} d={path} fill="none" stroke={d.color} strokeWidth={thickness} strokeLinecap="round" />
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold text-slate-800">{centerValue}</span>
          <span className="text-[10px] text-slate-400">{centerLabel}</span>
        </div>
      </div>
      <ul className="space-y-2 text-xs">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
            <span className="text-slate-600">{d.label}</span>
            <span className="font-semibold text-slate-800">{num(d.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
