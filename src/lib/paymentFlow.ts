import { useSyncExternalStore } from 'react'
import { SENDER_WALLETS, type Driver, type Transaction } from './domain'
import { etb } from './money'
import {
  checkStatus, continueGrant, createIncomingPayment, createOutgoingPayment, createQuote, requestGrant,
  resolveWalletAddress, settle, type AccessToken, type IncomingPayment, type Outcome, type PendingGrant, type Quote,
} from './openPayments'

/**
 * The passenger's payment in progress. It lives in sessionStorage so a refresh
 * mid-flow doesn't lose it, and it never contains credentials.
 */
export type Draft = {
  driverId: string
  fareMinor: number
  passengers?: number
  walletId: SenderWalletId
  outcome: Outcome
  incoming?: IncomingPayment
  quote?: Quote
  grant?: PendingGrant
  token?: AccessToken
  txId?: string
}
type SenderWalletId = (typeof SENDER_WALLETS)[number]['id']

const KEY = 'taxipay:draft'
let draft: Draft | null = read()
const listeners = new Set<() => void>()

function read(): Draft | null {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEY) : null
    return raw ? (JSON.parse(raw) as Draft) : null
  } catch {
    return null
  }
}

export function setDraft(next: Draft | null) {
  draft = next
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next))
    else sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l())
}

export const getDraft = () => draft
export const useDraft = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getDraft, () => null)

export const senderWallet = (id: SenderWalletId) => SENDER_WALLETS.find((w) => w.id === id) ?? SENDER_WALLETS[0]

/** Review step: resolve the driver's wallet, create the incoming payment and a quote from the chosen wallet. */
export function prepareQuote(d: Draft, drivers: Driver[], now = Date.now()): Draft {
  const driver = drivers.find((x) => x.id === d.driverId)
  if (!driver) throw new Error('Unknown driver')
  const wallet = resolveWalletAddress(driver.walletAddress, drivers)
  const incoming = createIncomingPayment(wallet, etb(d.fareMinor), now)
  const quote = createQuote(senderWallet(d.walletId), incoming, now)
  return { ...d, incoming, quote, grant: undefined, token: undefined, txId: undefined }
}

export function startConsent(d: Draft): Draft {
  if (!d.quote) throw new Error('No quote')
  return { ...d, grant: requestGrant(d.quote) }
}

/* ── Processing ──────────────────────────────────────────── */

export const PROCESS_STEPS = ['wallet', 'incoming', 'quote', 'grant', 'outgoing', 'settle', 'confirm'] as const
export type ProcessStep = (typeof PROCESS_STEPS)[number]
/** Steps already done by the time processing starts (they happened on earlier screens). */
export const STEPS_DONE_BEFORE_PROCESSING = 4

export type RunResult =
  | { status: 'completed'; checkedAfterUncertain: boolean }
  | { status: 'failed'; reason: 'declined' | 'expired' }

type RunDeps = {
  wait: (ms: number) => Promise<void>
  onStep: (index: number) => void
  onUncertain?: () => void
  now?: () => number
}

/**
 * Executes the consent → outgoing payment → settlement → confirmation part.
 * Returns the final status; never reports success it hasn't confirmed.
 */
export async function runPayment(d: Draft, deps: RunDeps): Promise<RunResult> {
  if (!d.quote || !d.grant) throw new Error('Payment not ready')
  const now = deps.now ?? Date.now
  const token = d.token ?? continueGrant(d.grant, true)

  deps.onStep(4)
  await deps.wait(650)
  try {
    createOutgoingPayment(d.quote, token, now())
  } catch {
    return { status: 'failed', reason: 'expired' }
  }

  deps.onStep(5)
  await deps.wait(900)
  const settlement = settle(d.outcome)
  if (settlement === 'failed') return { status: 'failed', reason: 'declined' }

  deps.onStep(6)
  await deps.wait(700)
  if (settlement === 'uncertain') {
    deps.onUncertain?.()
    await deps.wait(1600)
    const checked = checkStatus(settlement)
    if (checked === 'failed') return { status: 'failed', reason: 'declined' }
    return { status: 'completed', checkedAfterUncertain: true }
  }
  return { status: 'completed', checkedAfterUncertain: false }
}

let refSeq = Math.floor(Math.random() * 9000) + 1000
export const newRef = () => `TP-SIM-${(refSeq++).toString().padStart(4, '0')}`

export function transactionFromDraft(d: Draft, driver: Driver, status: Transaction['status'], id = crypto.randomUUID()): Transaction {
  const q = d.quote!
  return {
    id,
    ref: newRef(),
    driverId: driver.id,
    driverName: driver.name,
    plate: driver.plate,
    receiveMinor: q.receiveAmount.value,
    feeMinor: q.debitAmount.value - q.receiveAmount.value,
    debitMinor: q.debitAmount.value,
    senderWallet: senderWallet(d.walletId).label,
    status,
    createdAt: Date.now(),
    simulated: true,
    example: false,
  }
}
