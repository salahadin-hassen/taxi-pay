/**
 * The planned USSD menu, as a pure state machine. The /ussd preview runs it in
 * the browser so anyone can try the flow; a real deployment would run the same
 * steps on the server behind a mobile operator's USSD gateway, then make the
 * same Open Payments calls as the app. Wallet approval stays with the wallet:
 * the PIN screen belongs to the rider's wallet, never to TaxiPay.
 */
import type { Driver, SenderWallet } from './domain'
import { SENDER_WALLETS } from './domain'
import { feeFor, parseEtb } from './money'

export type UssdScreen =
  | 'idle' | 'menu' | 'lang' | 'code' | 'amount' | 'confirm' | 'wallet' | 'pin'
  | 'paid' | 'ended' | 'declined' | 'timeout'

export type UssdError = 'choose' | 'noTaxi' | 'badAmount' | 'badPin'

export type UssdState = {
  screen: UssdScreen
  driverId?: string
  fareMinor?: number
  walletId?: SenderWallet['id']
  error?: UssdError
  /** the code the rider typed, for "no taxi with code …" */
  typed?: string
}

export type UssdEffect = { type: 'lang'; lang: 'en' | 'om' | 'am' } | { type: 'pay' }

export const USSD_IDLE: UssdState = { screen: 'idle' }
/** Operators close idle USSD sessions after a minute or two. Nothing is charged before the PIN. */
export const USSD_TIMEOUT_MS = 90_000
export const FINISHED: UssdScreen[] = ['idle', 'paid', 'ended', 'declined', 'timeout']

const digits = (s: string) => s.replace(/\D/g, '')

/**
 * Example short code for the preview: *8294# spells *TAXI# on a keypad. The real
 * code is assigned by the mobile operator. `*8294*0142#` jumps straight to taxi 0142,
 * as operator USSD menus allow.
 */
export const USSD_CODE = '*8294#'

export type DialResult =
  | { kind: 'empty' }
  | { kind: 'call' }          // a phone number: not part of the preview
  | { kind: 'unknown' }       // some other USSD code
  | { kind: 'session'; state: UssdState }

/** What happens when the rider presses the call button. */
export function ussdDial(raw: string, drivers: Driver[]): DialResult {
  const v = raw.replace(/\s/g, '')
  if (!v) return { kind: 'empty' }
  if (v === USSD_CODE) return { kind: 'session', state: { screen: 'menu' } }
  const quick = /^\*8294\*(\d{1,6})#$/.exec(v)
  if (quick) return { kind: 'session', state: ussdReply({ screen: 'code' }, quick[1], drivers).state }
  if (/^\*[\d*]*#$/.test(v)) return { kind: 'unknown' }
  return { kind: 'call' }
}
/** "0142" finds TX-0142: riders type only the digits on the sticker. */
export const findByTaxiCode = (drivers: Driver[], input: string) => {
  const d = digits(input)
  return d ? drivers.find((x) => digits(x.code) === d || digits(x.id) === d) : undefined
}

export const ussdWallet = (s: UssdState) => SENDER_WALLETS.find((w) => w.id === s.walletId) ?? SENDER_WALLETS[0]
/** What the rider's wallet would debit: the fare plus that wallet's own fee, shown before the PIN. */
export const ussdDebit = (s: UssdState) => {
  const fee = feeFor(s.fareMinor ?? 0, ussdWallet(s).feeBasisPoints)
  return { fee, debit: (s.fareMinor ?? 0) + fee }
}

/** One reply from the rider. Returns the next state and anything the app must do. */
export function ussdReply(s: UssdState, raw: string, drivers: Driver[]): { state: UssdState; effect?: UssdEffect } {
  const input = raw.trim()
  const go = (next: UssdState, effect?: UssdEffect) => ({ state: next, effect })
  const keep = (error: UssdError, extra: Partial<UssdState> = {}) => go({ ...s, ...extra, error })
  const base = { driverId: s.driverId, fareMinor: s.fareMinor, walletId: s.walletId }

  switch (s.screen) {
    case 'idle': case 'paid': case 'ended': case 'declined': case 'timeout':
      return go({ screen: 'menu' }) // dialling starts a new session
    case 'menu':
      if (input === '1') return go({ screen: 'code' })
      if (input === '2') return go({ screen: 'lang' })
      if (input === '0') return go({ screen: 'ended' })
      return keep('choose')
    case 'lang': {
      const lang = ({ 1: 'en', 2: 'om', 3: 'am' } as const)[input as '1' | '2' | '3']
      if (lang) return go({ screen: 'menu' }, { type: 'lang', lang })
      if (input === '0') return go({ screen: 'menu' })
      return keep('choose')
    }
    case 'code': {
      if (input === '0') return go({ screen: 'menu' })
      const d = findByTaxiCode(drivers, input)
      if (!d) return keep('noTaxi', { typed: digits(input) || input })
      return d.fareMinor ? go({ screen: 'confirm', driverId: d.id, fareMinor: d.fareMinor }) : go({ screen: 'amount', driverId: d.id })
    }
    case 'amount': {
      if (input === '0') return go({ screen: 'code' })
      const minor = parseEtb(input)
      if (minor === null || minor < 100 || minor > 500_000) return keep('badAmount')
      return go({ ...base, screen: 'confirm', fareMinor: minor })
    }
    case 'confirm':
      if (input === '1') return go({ ...base, screen: 'wallet' })
      if (input === '2' || input === '0') return go({ screen: 'ended' })
      return keep('choose')
    case 'wallet':
      if (input === '1' || input === '2') return go({ ...base, screen: 'pin', walletId: SENDER_WALLETS[Number(input) - 1].id })
      if (input === '0') return go({ screen: 'ended' })
      return keep('choose')
    case 'pin':
      // Simulated wallet: any four digits approve. A real wallet checks the PIN itself.
      if (!/^\d{4}$/.test(input)) return keep('badPin')
      return go({ ...base, screen: 'paid' }, { type: 'pay' })
  }
}

/** The rider presses Cancel. On the wallet's PIN screen that is a decline, which the rider is told about. */
export const ussdCancel = (s: UssdState): UssdState => ({ screen: s.screen === 'pin' ? 'declined' : 'ended' })
