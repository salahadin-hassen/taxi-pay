import { useMemo } from 'react'
import { qrMatrix, qrPath } from '../lib/qr'

/**
 * Crisp SVG QR code, drawn exactly to the standard: square modules and square
 * finder patterns, a four-module quiet zone, no styling that a camera has to
 * forgive. `label` is the accessible name (what the code does, not the URL).
 */
export function QRCode({ value, label, size = 240, fg = '#0a1a33', bg = '#ffffff', className }: {
  value: string; label: string; size?: number; fg?: string; bg?: string; className?: string
}) {
  const { d, n } = useMemo(() => {
    const m = qrMatrix(value)
    return { d: qrPath(m), n: m.length }
  }, [value])
  const total = n + 8
  return (
    <svg className={className} width={size} height={size} viewBox={`0 0 ${total} ${total}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={total} height={total} fill={bg} />
      <path d={d} fill={fg} />
    </svg>
  )
}
