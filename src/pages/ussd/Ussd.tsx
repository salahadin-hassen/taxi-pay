import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { fmt, setLang, useT } from '../../i18n'
import { shortName, type Driver } from '../../lib/domain'
import { formatEtb } from '../../lib/money'
import { newRef } from '../../lib/paymentFlow'
import { Link } from '../../lib/router'
import { allDrivers, upsertTransaction, useAppState } from '../../lib/store'
import { findByTaxiCode, USSD_CODE, USSD_TIMEOUT_MS, ussdCancel, ussdDebit, ussdDial, ussdReply, ussdWallet, type UssdState } from '../../lib/ussd'
import { LangMenu } from '../../components/chrome'
import { lookupDriver } from '../../lib/directory'
import { Icon } from '../../components/Icon'
import { SimulatedTag } from '../../components/ui'

const KEYS: [string, string][] = [
  ['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
  ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', ''],
]
const QUICK = '*8294*0142#'
const ROUND_TRIP_MS = 650 // the network round trip a USSD reply takes
const clock = () => Date.now()
const buzz = () => { try { navigator.vibrate?.(8) } catch { /* not supported */ } }
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

type Dialog =
  | { kind: 'running' }
  | { kind: 'message'; text: string }  // one-way: a single OK
  | { kind: 'session' }                 // the live menu: reply, Cancel, Send
type Sms = { ref: string; rider: string; driver: string }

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

/**
 * The planned USSD channel as a phone: a dialer, the "USSD code running" wait,
 * the operator's menu pop-ups, the wallet's own PIN prompt and an SMS receipt.
 * Simulated in the browser; a finished payment is recorded on this device so
 * the driver app open in another tab sees it arrive.
 */
export function UssdPage() {
  const t = useT()
  const u = t.ussdSim
  const state = useAppState()
  const drivers = useMemo(() => allDrivers(state), [state])

  const [number, setNumber] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [s, setS] = useState<UssdState>({ screen: 'menu' })
  const [reply, setReply] = useState('')
  const [sms, setSms] = useState<Sms | null>(null)
  const [banner, setBanner] = useState(false)
  const [deadline, setDeadline] = useState(0)
  const [time, setTime] = useState(() => new Date())
  const replyRef = useRef<HTMLInputElement>(null)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, reduced() ? Math.min(ms, 120) : ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const driver = drivers.find((d) => d.id === s.driverId)
  const inSession = dialog?.kind === 'session'

  // The status bar clock.
  useEffect(() => {
    const id = window.setInterval(() => setTime(new Date()), 15_000)
    return () => clearInterval(id)
  }, [])

  // Operators drop a silent session. Nothing is charged before the PIN, so a timeout costs nothing.
  useEffect(() => {
    if (!inSession) return
    const id = window.setInterval(() => {
      if (clock() >= deadline) { setDialog({ kind: 'message', text: u.timeout }); setReply('') }
    }, 1000)
    return () => clearInterval(id)
  }, [inSession, deadline, u.timeout])

  useEffect(() => { if (inSession) replyRef.current?.focus() }, [inSession, s])

  /** Show the operator's "running" spinner, then the next screen. */
  const roundTrip = (next: () => void) => {
    setDialog({ kind: 'running' })
    later(next, ROUND_TRIP_MS)
  }
  const openSession = (next: UssdState) => {
    setS(next)
    setReply('')
    setDeadline(clock() + USSD_TIMEOUT_MS)
    setDialog({ kind: 'session' })
  }
  const close = () => { setDialog(null); setReply(''); setS({ screen: 'menu' }) }

  const call = () => {
    if (dialog) return
    buzz()
    const r = ussdDial(number, drivers)
    if (r.kind === 'empty') { setNumber(USSD_CODE); return } // like a dialer recalling the last code
    setBanner(false)
    if (r.kind === 'session') roundTrip(() => openSession(r.state))
    else roundTrip(() => setDialog({ kind: 'message', text: fmt(r.kind === 'call' ? u.notCall : u.unknownCode, { code: USSD_CODE }) }))
  }

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    // A taxi registered on another phone: look it up in the shared directory first.
    let known = drivers
    if (s.screen === 'code' && reply.trim() && !findByTaxiCode(drivers, reply)) {
      const found = await lookupDriver(reply.replace(/\D/g, ''))
      if (found) known = [...drivers, found]
    }
    const { state: next, effect } = ussdReply(s, reply, known)
    if (effect?.type === 'lang') setLang(effect.lang)
    if (next.screen === 'ended') { close(); return }
    if (next.error) { setS(next); setReply(''); return } // a typo is answered at once, like on a phone
    roundTrip(() => {
      if (effect?.type === 'pay' && driver) {
        const ref = recordPayment(next, driver)
        const { debit } = ussdDebit(next)
        const plate = driver.plate.replace(/-/g, '‑')
        setSms({
          ref,
          rider: fmt(u.smsRiderText, { amount: formatEtb(debit), name: shortName(driver.name), plate, ref }),
          driver: fmt(u.smsDriverText, { amount: formatEtb(next.fareMinor ?? 0), ref }),
        })
        setS(next)
        setDialog({ kind: 'message', text: fmt(u.paid, { amount: formatEtb(next.fareMinor ?? 0), name: shortName(driver.name), ref }) })
        later(() => { setBanner(true); buzz() }, 1400)
        return
      }
      openSession(next)
    })
  }

  const cancel = () => {
    if (ussdCancel(s).screen === 'declined') setDialog({ kind: 'message', text: u.declined })
    else close()
  }

  const press = (k: string) => {
    buzz()
    if (inSession) { setReply((v) => (v + k).slice(0, 12)); replyRef.current?.focus() }
    else if (!dialog) setNumber((v) => (v + k).slice(0, 20))
  }

  // A keyboard works too, on a laptop at the demo table.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialog || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement)?.closest('input, textarea, select, button')) return
      if (/^[\d*#]$/.test(e.key)) { setNumber((v) => (v + e.key).slice(0, 20)); e.preventDefault() }
      else if (e.key === 'Backspace') setNumber((v) => v.slice(0, -1))
      else if (e.key === 'Enter') call()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const name = driver ? shortName(driver.name) : ''
  const amount = formatEtb(s.fareMinor ?? 0)
  const { fee, debit } = ussdDebit(s)
  const sessionText: Partial<Record<UssdState['screen'], string>> = {
    menu: u.menu,
    lang: u.langMenu,
    code: u.code,
    amount: fmt(u.amount, { name, plate: driver?.plate ?? '' }),
    confirm: fmt(u.confirm, { name, plate: driver?.plate ?? '', amount }),
    wallet: fmt(u.wallet, { amount }),
    pin: fmt(u.pin, { wallet: ussdWallet(s).label, debit: formatEtb(debit), name, fee: fee ? fmt(u.feeSome, { fee: formatEtb(fee) }) : u.feeNone }),
  }
  const errors = { choose: u.errChoose, noTaxi: fmt(u.errNoTaxi, { code: s.typed ?? '' }), badAmount: u.errAmount, badPin: u.errPin }
  const pin = inSession && s.screen === 'pin'
  const lines = (text: string) => text.split('\n').map((line, i) => <span key={i}>{line}</span>)
  const hhmm = time.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="ud">
      <header className="ud__top">
        <Link to="/" className="ud__back" aria-label={t.common.back}><Icon name="arrowLeft" size={20} /></Link>
        <p className="ud__tags"><span className="ud__tag">{u.tag}</span><SimulatedTag /></p>
        <LangMenu tone="light" />
      </header>

      <main id="main" className="ud__stage">
        <section className="ud__phone" aria-label={u.screen}>
          <div className="handset">
            <div className="handset__status" aria-hidden="true">
              <span>{hhmm}</span>
              <span className="handset__status-right">
                <span className="handset__nodata">{u.noData}</span>
                <svg width="17" height="12" viewBox="0 0 17 12"><rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" /><rect x="4.5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor" /><rect x="9" y="3" width="3" height="9" rx="1" fill="currentColor" /><rect x="13.5" y="0" width="3" height="12" rx="1" fill="currentColor" opacity="0.35" /></svg>
                <svg width="25" height="12" viewBox="0 0 25 12"><rect x="0.5" y="0.5" width="21" height="11" rx="3" fill="none" stroke="currentColor" opacity="0.45" /><rect x="2" y="2" width="14" height="8" rx="1.6" fill="currentColor" /><rect x="23" y="4" width="1.6" height="4" rx="0.8" fill="currentColor" opacity="0.45" /></svg>
              </span>
            </div>

            {banner && sms && (
              <button type="button" className="notif" onClick={() => setBanner(false)}>
                <span className="notif__icon" aria-hidden="true"><Icon name="receipt" size={16} /></span>
                <span className="notif__body" role="status">
                  <span className="notif__meta">{u.notifApp} · {u.now}</span>
                  <span className="notif__title">TaxiPay</span>
                  <span className="notif__text">{sms.rider}</span>
                </span>
              </button>
            )}

            <div className="dialer">
              <div className="dialer__display">
                <output className={`dialer__number${number.length > 11 ? ' dialer__number--long' : ''}`} aria-live="polite">{number || ' '}</output>
                {!number && (
                  <button type="button" className="dialer__hint" onClick={() => setNumber(USSD_CODE)}>
                    {u.exampleCode} <b>{USSD_CODE}</b>
                  </button>
                )}
              </div>

              <div className="dialer__keys" role="group" aria-label={u.keypad}>
                {KEYS.map(([k, letters]) => (
                  <button key={k} type="button" className="dialer__key" onClick={() => press(k)} aria-label={k} disabled={!!dialog && !inSession}>
                    <span className="dialer__digit">{k}</span>
                    <span className="dialer__letters" aria-hidden="true">{letters || ' '}</span>
                  </button>
                ))}
              </div>

              <div className="dialer__actions">
                <span />
                <button type="button" className="dialer__call" onClick={call} aria-label={u.call} disabled={!!dialog}>
                  <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" /></svg>
                </button>
                {number && !dialog ? (
                  <button type="button" className="dialer__del" onClick={() => setNumber((v) => v.slice(0, -1))} aria-label={u.del}>
                    <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true"><path d="M8 1h15a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8L1 10z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="m12 6 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                  </button>
                ) : <span />}
              </div>
            </div>

            {dialog && (
              <div className="ussd-dlg__scrim">
                {dialog.kind === 'running' ? (
                  <div className="ussd-dlg ussd-dlg--running" role="status">
                    <span className="ussd-dlg__spinner" aria-hidden="true" />
                    <span>{u.running}</span>
                  </div>
                ) : dialog.kind === 'message' ? (
                  <div className="ussd-dlg" role="alertdialog" aria-modal="true" aria-labelledby="ussd-msg">
                    <p id="ussd-msg" className="ussd-dlg__text">{lines(dialog.text)}</p>
                    <div className="ussd-dlg__btns">
                      <MessageOk label={u.ok} onClick={close} />
                    </div>
                  </div>
                ) : (
                  <form className={`ussd-dlg${pin ? ' ussd-dlg--wallet' : ''}`} role="dialog" aria-modal="true" aria-labelledby="ussd-text" onSubmit={send}>
                    {pin && <p className="ussd-dlg__wallet"><Icon name="lock" size={14} />{u.pinTitle}</p>}
                    <p id="ussd-text" className="ussd-dlg__text" aria-live="assertive">{lines(sessionText[s.screen] ?? '')}</p>
                    {s.error && <p className="ussd-dlg__error" role="alert">{errors[s.error]}</p>}
                    <input
                      ref={replyRef}
                      className="ussd-dlg__input"
                      value={reply}
                      onChange={(e) => setReply(e.target.value.replace(/[^\d*#.]/g, '').slice(0, 12))}
                      inputMode="numeric"
                      type={pin ? 'password' : 'text'}
                      autoComplete="off"
                      aria-label={u.reply}
                    />
                    <div className="ussd-dlg__btns">
                      <button type="button" className="ussd-dlg__btn" onClick={cancel}>{t.common.cancel}</button>
                      <button type="submit" className="ussd-dlg__btn">{u.send}</button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>

        <aside className="ud__info">
          <h1 className="ud__title">{u.title}</h1>
          <p className="ud__lead">{u.lead}</p>
          <h2 className="ud__how-title">{u.howTitle}</h2>
          <ol className="ud__how">
            <li><span>1</span>{fmt(u.how1, { code: USSD_CODE })}</li>
            <li><span>2</span>{u.how2}</li>
            <li><span>3</span>{u.how3}</li>
            <li><span>4</span>{u.how4}</li>
          </ol>
          <p className="ud__shortcut">{fmt(u.shortcut, { code: QUICK })}</p>

          {sms && (
            <div className="ud__driver" aria-live="polite">
              <p className="ud__driver-label">{u.driverPhone}</p>
              <p className="ud__driver-sms">{sms.driver}</p>
              <Link to="/driver" className="ud__driver-link"><Icon name="arrowRight" size={16} />{u.driverLink}</Link>
            </div>
          )}

          <p className="ud__foot">{u.foot}</p>
        </aside>
      </main>
    </div>
  )
}

/** The OK on a one-way USSD message takes focus, as a phone's dialog does. */
function MessageOk({ label, onClick }: { label: string; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return <button ref={ref} type="button" className="ussd-dlg__btn" onClick={onClick}>{label}</button>
}
