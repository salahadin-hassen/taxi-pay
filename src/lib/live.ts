/**
 * Client for the TaxiPay Open Payments server (server/op-server.mjs).
 * The server holds the keys and talks to the Interledger test network; the
 * browser only starts a payment, sends the passenger to their wallet, and
 * reads the status back. Nothing here ever holds credentials.
 */
import { useEffect, useState } from 'react'

export type Health = { configured: boolean; clientWallet: string | null; demoDriverWallet: string | null; demoPassengerWallet: string | null }
export type LiveAmount = { value: string; assetCode: string; assetScale: number }
export type LiveStatus = 'awaiting_consent' | 'sending' | 'completed' | 'failed' | 'declined'
export type LiveSession = {
  sid: string
  status: LiveStatus
  driverId: string
  fareMinor: number
  passengers: number
  sender: { id: string; publicName?: string; assetCode: string } | null
  receiver: { id: string; publicName?: string; assetCode: string } | null
  quote: { debitAmount: LiveAmount; receiveAmount: LiveAmount; expiresAt?: string } | null
  received: LiveAmount | null
  incomingPayment: string | null
  outgoingPayment: string | null
  steps: { name: string; at: number }[]
  error: string | null
}
export type WalletInfo = { id: string; publicName?: string; assetCode: string; assetScale: number }

export class LiveError extends Error {
  readonly code: string
  constructor(code: string, message: string) { super(message); this.code = code }
}

/** Same origin on the web. The Android app is built with VITE_API_BASE pointing at the server. */
const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? ''

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}/api/op${path}`, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } })
  } catch {
    throw new LiveError('offline', 'No connection to the TaxiPay server')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new LiveError(body.error ?? 'error', body.message ?? `HTTP ${res.status}`)
  return body as T
}

let healthPromise: Promise<Health | null> | null = null
/** Is the live test network available? Null when the server isn't running. */
export const getHealth = () => (healthPromise ??= api<Health>('/health').catch(() => null))

export function useLiveHealth() {
  const [h, setH] = useState<Health | null | undefined>(undefined)
  useEffect(() => { let on = true; getHealth().then((v) => on && setH(v)); return () => { on = false } }, [])
  return h // undefined while loading
}

export const resolveWallet = (url: string) => api<WalletInfo>(`/wallet?url=${encodeURIComponent(url)}`)

export const startLive = (args: { driverWallet: string; passengerWallet: string; fareMinor: number; driverId: string; passengers: number }) =>
  api<{ sid: string; redirect: string }>('/start', { method: 'POST', body: JSON.stringify({ ...args, returnTo: window.location.origin + window.location.pathname }) })

export const getLive = (sid: string) => api<LiveSession>(`/status?sid=${encodeURIComponent(sid)}`)

export const formatLive = (a: LiveAmount | null | undefined) =>
  a ? `${a.assetCode} ${(Number(a.value) / 10 ** a.assetScale).toLocaleString('en', { minimumFractionDigits: Math.min(2, a.assetScale), maximumFractionDigits: a.assetScale })}` : '—'

const WALLET_KEY = 'taxipay:passenger-wallet'
export const savedPassengerWallet = () => { try { return localStorage.getItem(WALLET_KEY) ?? '' } catch { return '' } }
export const savePassengerWallet = (v: string) => { try { localStorage.setItem(WALLET_KEY, v) } catch { /* ignore */ } }

/** Which test-network wallet a driver is paid into. Example taxis use the demo driver wallet. */
export function liveDriverWallet(driver: { example: boolean; walletAddress: string }, health: Health | null | undefined) {
  if (!health?.configured) return null
  return driver.example ? health.demoDriverWallet : driver.walletAddress
}
