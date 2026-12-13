import { useSyncExternalStore } from 'react'
import { EXAMPLE_DRIVERS, type Driver, type Transaction } from './domain'

/**
 * Device-local state, persisted to localStorage and synced across tabs, so a
 * payment made in the passenger tab arrives live on the driver's dashboard in
 * another tab. TaxiPay never stores wallet credentials — there are none here.
 */
export type State = {
  driverId: string | null      // the driver signed in on this device
  registered: Driver[]          // drivers registered on this device
  known: Driver[]               // drivers looked up in the shared directory (registered on other devices)
  transactions: Transaction[]
}

const KEY = 'taxipay:v1'
const empty: State = { driverId: null, registered: [], known: [], transactions: [] }

function load(): State {
  if (typeof localStorage === 'undefined') return empty
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...empty, ...(JSON.parse(raw) as State) } : empty
  } catch {
    return empty
  }
}

let state: State = load()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load()
      emit()
    }
  })
}

export function getState() {
  return state
}

export function setState(update: (s: State) => State) {
  state = update(state)
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* private mode or quota: keep working in memory */
  }
  emit()
}

export function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The whole state object; its identity only changes on writes, so derive with useMemo. */
export function useAppState(): State {
  return useSyncExternalStore(subscribe, getState, () => empty)
}

/* ── Queries ─────────────────────────────────────────────── */

export const allDrivers = (s: State): Driver[] => [...s.registered, ...EXAMPLE_DRIVERS, ...s.known.filter((k) => !s.registered.some((r) => r.id === k.id))]

export function findDriver(s: State, query: string): Driver | undefined {
  const q = query.trim().toLowerCase()
  return allDrivers(s).find(
    (d) => d.id.toLowerCase() === q || d.code.toLowerCase() === q || d.walletAddress.toLowerCase() === q,
  )
}

export const currentDriver = (s: State) => (s.driverId ? allDrivers(s).find((d) => d.id === s.driverId) ?? null : null)

export const transactionsFor = (s: State, driverId: string) =>
  s.transactions.filter((t) => t.driverId === driverId).sort((a, b) => b.createdAt - a.createdAt)

/* ── Commands ────────────────────────────────────────────── */

export function registerDriver(d: Driver) {
  setState((s) => ({ ...s, driverId: d.id, registered: [d, ...s.registered.filter((r) => r.id !== d.id)] }))
}

export function signInAsExample(driverId: string, seed: Transaction[]) {
  setState((s) => ({
    ...s,
    driverId,
    transactions: [...s.transactions.filter((t) => !(t.example && t.driverId === driverId)), ...seed],
  }))
}

export function signOut() {
  setState((s) => ({ ...s, driverId: null }))
}

/** Keep a driver from the shared directory on this device, so it also works offline later. */
export function rememberDriver(d: Driver) {
  setState((s) => ({ ...s, known: [d, ...s.known.filter((k) => k.id !== d.id)].slice(0, 50) }))
}

export function upsertTransaction(tx: Transaction) {
  setState((s) => ({ ...s, transactions: [tx, ...s.transactions.filter((t) => t.id !== tx.id)] }))
}

export function resetDevice() {
  setState(() => empty)
}
