import qrcode from 'qrcode-generator'
import type { Driver } from './domain'

/** Boolean module matrix for `text`. Error correction Q: a quarter of the code can be creased, scuffed or dirty. */
export function qrMatrix(text: string, ecc: 'L' | 'M' | 'Q' | 'H' = 'Q'): boolean[][] {
  const qr = qrcode(0, ecc)
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)))
}

/** One SVG path for all dark modules, run-length merged per row (small DOM, crisp at any size). */
export function qrPath(m: boolean[][], quiet = 4): string {
  let d = ''
  m.forEach((row, r) => {
    let c = 0
    while (c < row.length) {
      if (!row[c]) { c++; continue }
      const start = c
      while (c < row.length && row[c]) c++
      d += `M${start + quiet} ${r + quiet}h${c - start}v1h-${c - start}z`
    }
  })
  return d
}

/**
 * What a TaxiPay code encodes: a short link into this app with the taxi code,
 * so any phone camera opens the right screen. The phone finds the driver's
 * name, plate and wallet in the shared driver directory, so the link stays
 * short: fewer, bigger squares that still scan when the sticker is creased or
 * printed in grey. With a fare set by the driver it also carries the amount.
 * Older stickers with a ?w= wallet parameter still work.
 */
export function payLink(driver: Driver, origin: string, fareMinor?: number): string {
  return `${origin}/#/pay/${driver.id}${fareMinor ? `?amount=${fareMinor}` : ''}`
}

/** Read a scanned or typed value: a pay link, a wallet address, or a taxi code. */
export function parseScanned(value: string): { driverQuery: string; fareMinor?: number } | null {
  const v = value.trim()
  if (!v) return null
  const m = v.match(/#\/pay\/([\w-]+)(?:\?(.*))?$/)
  if (m) {
    const params = new URLSearchParams(m[2] ?? '')
    const amount = Number(params.get('amount'))
    return { driverQuery: m[1], fareMinor: Number.isInteger(amount) && amount > 0 ? amount : undefined }
  }
  if (/^(https:\/\/|\$)/i.test(v)) return { driverQuery: v.startsWith('$') ? `https://${v.slice(1)}` : v }
  const code = v.toUpperCase().replace(/\s+/g, '')
  if (/^TX-?\d{3,4}[A-Z]?$/.test(code)) return { driverQuery: code.includes('-') ? code : `TX-${code.slice(2)}` }
  return { driverQuery: v }
}
