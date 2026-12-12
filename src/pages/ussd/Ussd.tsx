import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { fmt, setLang, useT } from '../../i18n'
import { shortName, type Driver } from '../../lib/domain'
import { formatEtb } from '../../lib/money'
import { newRef } from '../../lib/paymentFlow'
import { Link } from '../../lib/router'
import { allDrivers, upsertTransaction, useAppState } from '../../lib/store'
import { FINISHED, USSD_IDLE, USSD_TIMEOUT_MS, ussdCancel, ussdDebit, ussdReply, ussdWallet, type UssdState } from '../../lib/ussd'
import { AppBar, AppScreen } from '../../components/chrome'
import { Icon } from '../../components/Icon'
import { Button, SimulatedTag } from '../../components/ui'

const clock = () => Date.now()
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']

/**
 * The planned USSD channel, simulated in the browser: a rider with no data
 * dials a code, types the taxi code from the sticker, checks the driver and
 * approves on their wallet's own PIN screen. A finished payment is recorded on
 * this device as Simulated, so the driver app open in another tab sees it arrive.
 */
/** Put the simulated payment on this device, so the driver app sees it arrive. Returns its reference. */
function recordPayment(s: UssdState, driver: Driver) {
  const { fee, debit } = ussdDebit(s)
  const ref = newRef()
  upsertTransaction({
    id: crypto.randomUUID(), ref, driverId: driver.id, driverName: driver.name, plate: driver.plate,
    receiveMinor: s.fareMinor ?? 0, feeMinor: fee, debitMinor: debit,
    senderWallet: `${ussdWallet(s).label} · USSD`, status: 'completed',
    createdAt: Date.now(), simulated: true, example: false,
  })
  return ref
}

export function UssdPage() {
  const t = useT()
  const u = t.ussdSim
  const state = useAppState()
  const drivers = useMemo(() => allDrivers(state), [state])
  const [s, setS] = useState<UssdState>(USSD_IDLE)
  const [input, setInput] = useState('')
  const [receipt, setReceipt] = useState<{ ref: string } | null>(null)
  const [deadline, setDeadline] = useState(0)
  const [now, setNow] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const live = !FINISHED.includes(s.screen)
  const driver = drivers.find((d) => d.id === s.driverId)

  // Operators drop a silent session. Nothing is charged before the PIN, so a timeout costs nothing.
  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= deadline) { setS({ screen: 'timeout' }); setInput('') }
    }, 1000)
    return () => clearInterval(id)
  }, [live, deadline])
  useEffect(() => { if (live) inputRef.current?.focus() }, [live])
  const left = Math.max(0, Math.ceil((deadline - now) / 1000))

  const send = (e?: FormEvent) => {
    e?.preventDefault()
    const { state: next, effect } = ussdReply(s, input, drivers)
    if (!live) setReceipt(null)
    if (effect?.type === 'lang') setLang(effect.lang)
    if (effect?.type === 'pay' && driver) setReceipt({ ref: recordPayment(next, driver) })
    const t = clock() // event time, not render time
    setNow(t)
    setDeadline(t + USSD_TIMEOUT_MS)
    setS(next)
    setInput('')
    inputRef.current?.focus()
  }

  const hangUp = () => { setS(ussdCancel(s)); setInput('') }

  const name = driver ? shortName(driver.name) : ''
  const amount = formatEtb(s.fareMinor ?? 0)
  const { fee, debit } = ussdDebit(s)
  const screenText: Record<UssdState['screen'], string> = {
    idle: u.idle,
    menu: u.menu,
    lang: u.langMenu,
    code: u.code,
    amount: fmt(u.amount, { name, plate: driver?.plate ?? '' }),
    confirm: fmt(u.confirm, { name, plate: driver?.plate ?? '', amount }),
    wallet: fmt(u.wallet, { amount }),
    pin: fmt(u.pin, { wallet: ussdWallet(s).label, debit: formatEtb(debit), name, fee: fee ? fmt(u.feeSome, { fee: formatEtb(fee) }) : u.feeNone }),
    paid: fmt(u.paid, { amount, name, ref: receipt?.ref ?? '' }),
    ended: u.ended,
    declined: u.declined,
    timeout: u.timeout,
  }
  const errors = { choose: u.errChoose, noTaxi: fmt(u.errNoTaxi, { code: s.typed ?? '' }), badAmount: u.errAmount, badPin: u.errPin }
  const lines = screenText[s.screen].split('\n')
  const pin = s.screen === 'pin'

  return (
    <AppScreen tone="paper">
      <AppBar title={u.title} back="/" />
      <div className="screen">
        <div className="screen__body ussd-sim">
          <div className="ussd-sim__intro">
            <p className="ussd-sim__tags"><span className="ussd-sim__tag">{u.tag}</span><SimulatedTag /></p>
            <p className="muted">{u.lead}</p>
          </div>

          <form className="ussd-sim__phone" onSubmit={send}>
            <div className={`ussd-sim__screen${pin ? ' ussd-sim__screen--wallet' : ''}`} role="status" aria-live="polite" aria-label={u.screen}>
              <div className="ussd-sim__text">
                {lines.map((line, i) => <span key={i} className={i === 0 ? 'ussd-sim__first' : undefined}>{line}</span>)}
              </div>
              {s.error && <p className="ussd-sim__error">{errors[s.error]}</p>}
              {live && (
                <label className="ussd-sim__reply">
                  <span className="sr-only">{u.reply}</span>
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value.replace(/[^\d*#.]/g, '').slice(0, 12))}
                    inputMode="numeric"
                    type={pin ? 'password' : 'text'}
                    autoComplete="off"
                    placeholder={u.reply}
                  />
                </label>
              )}
              {live && <p className="ussd-sim__clock" aria-hidden="true">{fmt(u.closes, { s: left })}</p>}
            </div>

            <div className="ussd-sim__keys" role="group" aria-label={u.keypad}>
              {KEYS.map((k) => (
                <button key={k} type="button" className="ussd-sim__key" disabled={!live} onClick={() => { setInput((v) => (v + k).slice(0, 12)); inputRef.current?.focus() }}>{k}</button>
              ))}
            </div>

            <div className="ussd-sim__actions">
              {live ? (
                <>
                  <Button type="button" variant="secondary" block onClick={hangUp} icon="x">{pin ? t.common.cancel : u.hangUp}</Button>
                  <Button type="submit" block>{u.send}</Button>
                </>
              ) : (
                <Button type="submit" block icon="phone">{u.dial}</Button>
              )}
            </div>
          </form>

          {s.screen === 'paid' && receipt && driver && (
            <section className="ussd-sim__sms" aria-label="SMS">
              <div className="sms">
                <p className="sms__to">{u.smsRider}</p>
                <p>{fmt(u.smsRiderText, { amount: formatEtb(debit), name, plate: driver.plate.replace(/-/g, '\u2011'), ref: receipt.ref })}</p>
              </div>
              <div className="sms">
                <p className="sms__to">{u.smsDriver}</p>
                <p>{fmt(u.smsDriverText, { amount, ref: receipt.ref })}</p>
              </div>
              <Link to="/driver" className="ussd-sim__driver"><Icon name="arrowRight" size={16} />{u.driverLink}</Link>
            </section>
          )}

          <p className="t-caption muted">{u.hint}</p>
        </div>
      </div>
    </AppScreen>
  )
}
