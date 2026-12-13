/**
 * The shared driver directory (server/registry.mjs). A driver registered on one
 * phone is published here, so a sticker printed from that phone works when any
 * passenger scans it. Only the public card is sent: never the phone number.
 */
import type { Driver } from './domain'
import { getState, rememberDriver } from './store'

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? ''

export type PublishResult = 'ok' | 'taken' | 'offline' | 'error'

/** The public card: what a passenger needs to check the taxi and pay it. */
const card = (d: Driver) => ({
  id: d.id, name: d.name, plate: d.plate, vehicle: d.vehicle, route: d.route, fareMinor: d.fareMinor, walletAddress: d.walletAddress,
})

export async function publishDriver(d: Driver): Promise<PublishResult> {
  if (d.example) return 'ok'
  try {
    const res = await fetch(`${BASE}/api/drivers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(card(d)) })
    if (res.ok) return 'ok'
    return res.status === 409 ? 'taken' : 'error'
  } catch {
    return 'offline'
  }
}

/** Find a taxi this device has not seen, by id ("taxi-8980") or code ("TX-8980", "8980"). */
export async function lookupDriver(query: string): Promise<Driver | null> {
  const q = query.trim()
  if (!/^(taxi-|tx-?)?\d{4}[a-z]?$/i.test(q)) return null
  // Venue Wi-Fi drops requests: try three times before saying the taxi doesn't exist.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${BASE}/api/drivers/${encodeURIComponent(q)}`, { cache: 'no-store' })
      if (res.status === 404) return null
      if (res.ok) {
        const d = (await res.json()) as Driver
        rememberDriver({ ...d, example: false })
        return d
      }
    } catch { /* network: retry */ }
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)))
  }
  return null
}

/** Publish the drivers registered on this device, so stickers printed before the directory existed work too. */
export async function syncRegistered() {
  for (const d of getState().registered) await publishDriver(d)
}
