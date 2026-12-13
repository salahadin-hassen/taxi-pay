import { describe, expect, it } from 'vitest'
import { EXAMPLE_DRIVERS, type Driver } from '../domain'
import { findByTaxiCode, USSD_IDLE, ussdCancel, ussdDebit, ussdDial, ussdReply, type UssdState } from '../ussd'

const noFare: Driver = { ...EXAMPLE_DRIVERS[0], id: 'taxi-0777', code: 'TX-0777', fareMinor: undefined, example: false }
const drivers = [...EXAMPLE_DRIVERS, noFare]

/** Dial, then send each reply in turn. */
const run = (...replies: string[]) => {
  let s: UssdState = USSD_IDLE
  const effects = []
  for (const r of ['', ...replies]) {
    const out = ussdReply(s, r, drivers)
    s = out.state
    if (out.effect) effects.push(out.effect)
  }
  return { s, effects }
}

describe('USSD menu', () => {
  it('pays a registered fare: code, check, wallet, PIN', () => {
    const { s, effects } = run('1', '0142', '1', '1', '1234')
    expect(s).toMatchObject({ screen: 'paid', driverId: 'taxi-0142', fareMinor: 1500, walletId: 'wallet-a' })
    expect(effects).toEqual([{ type: 'pay' }])
  })

  it('finds a taxi by the digits on the sticker only', () => {
    expect(findByTaxiCode(drivers, '0219')?.id).toBe('taxi-0219')
    expect(findByTaxiCode(drivers, 'TX-0219')?.id).toBe('taxi-0219')
    expect(findByTaxiCode(drivers, '9999')).toBeUndefined()
    expect(findByTaxiCode(drivers, '')).toBeUndefined()
  })

  it('stays on the code screen for an unknown taxi', () => {
    const { s } = run('1', '9999')
    expect(s).toMatchObject({ screen: 'code', error: 'noTaxi', typed: '9999' })
  })

  it('asks for the fare when the driver has not set one', () => {
    expect(run('1', '0777').s.screen).toBe('amount')
    expect(run('1', '0777', '0.5').s).toMatchObject({ screen: 'amount', error: 'badAmount' })
    expect(run('1', '0777', '20').s).toMatchObject({ screen: 'confirm', fareMinor: 2000 })
  })

  it('shows the wallet fee before the PIN', () => {
    const { s } = run('1', '0142', '1', '2')
    expect(s.screen).toBe('pin')
    expect(ussdDebit(s)).toEqual({ fee: 15, debit: 1515 })
  })

  it('needs a four-digit PIN and never pays before it', () => {
    const { s, effects } = run('1', '0142', '1', '1', '12')
    expect(s).toMatchObject({ screen: 'pin', error: 'badPin' })
    expect(effects).toEqual([])
  })

  it('declining on the wallet screen pays nothing', () => {
    const { s } = run('1', '0142', '1', '1')
    expect(ussdCancel(s)).toEqual({ screen: 'declined' })
    expect(ussdCancel(run('1').s)).toEqual({ screen: 'ended' })
  })

  it('switches language from the menu', () => {
    const { s, effects } = run('2', '2')
    expect(s.screen).toBe('menu')
    expect(effects).toEqual([{ type: 'lang', lang: 'om' }])
  })

  it('rejects a choice that is not on the menu', () => {
    expect(run('7').s).toMatchObject({ screen: 'menu', error: 'choose' })
  })
})

describe('dialling', () => {
  it('opens the menu for the TaxiPay code', () => {
    expect(ussdDial('*8294#', drivers)).toEqual({ kind: 'session', state: { screen: 'menu' } })
  })
  it('jumps to the driver check with a taxi code in the dial string', () => {
    expect(ussdDial('*8294*0142#', drivers)).toMatchObject({ kind: 'session', state: { screen: 'confirm', driverId: 'taxi-0142' } })
    expect(ussdDial('*8294*9999#', drivers)).toMatchObject({ kind: 'session', state: { screen: 'code', error: 'noTaxi' } })
  })
  it('tells other codes and phone numbers apart', () => {
    expect(ussdDial('*123#', drivers).kind).toBe('unknown')
    expect(ussdDial('0911', drivers).kind).toBe('call')
    expect(ussdDial(' ', drivers).kind).toBe('empty')
  })
})
