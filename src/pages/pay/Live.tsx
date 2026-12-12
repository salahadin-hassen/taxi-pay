import { useEffect, useMemo, useRef, useState } from 'react'
import { fmt, useT } from '../../i18n'
import { shortName } from '../../lib/domain'
import { formatLive, getLive, LiveError, type LiveSession } from '../../lib/live'
import { useOnline } from '../../lib/online'
import { allDrivers, upsertTransaction, useAppState } from '../../lib/store'
import { ActionBar, AppBar, AppScreen } from '../../components/chrome'
import { Icon } from '../../components/Icon'
import { Button, Plate } from '../../components/ui'

const ORDER = ['wallet_addresses', 'grant_incoming', 'incoming_payment', 'quote', 'grant_outgoing_requested', 'grant_outgoing_approved', 'outgoing_payment', 'received'] as const
const TERMINAL = new Set(['completed', 'failed', 'declined'])

/**
 * Where the passenger's wallet sends them back after approval. Polls the
 * TaxiPay server, which checks both wallets on the Interledger test network.
 * It never shows "paid" until the driver's wallet has received the money, and
 * a dropped connection only pauses the check: it never triggers a retry.
 */
export function LivePage({ sid }: { sid: string }) {
  const t = useT()
  const state = useAppState()
  const online = useOnline()
  const [s, setS] = useState<LiveSession | null>(null)
  const [lost, setLost] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recorded = useRef(false)
  const driver = useMemo(() => (s ? allDrivers(state).find((d) => d.id === s.driverId) : undefined), [state, s])

  useEffect(() => {
    let stop = false
    let timer = 0
    const tick = async () => {
      try {
        const next = await getLive(sid)
        if (stop) return
        setS(next); setLost(false); setError(null)
        if (TERMINAL.has(next.status)) return
      } catch (e) {
        if (stop) return
        if (e instanceof LiveError && e.code === 'offline') setLost(true)
        else { setError(e instanceof Error ? e.message : String(e)); return }
      }
      timer = window.setTimeout(tick, 1500)
    }
    tick()
    const resume = () => { clearTimeout(timer); tick() }
    window.addEventListener('online', resume)
    return () => { stop = true; clearTimeout(timer); window.removeEventListener('online', resume) }
  }, [sid])

  // Put the confirmed payment on this device, so the driver tab sees it arrive.
  useEffect(() => {
    if (!s || !driver || recorded.current || !TERMINAL.has(s.status)) return
    recorded.current = true
    upsertTransaction({
      id: `live-${s.sid}`,
      ref: `TP-LIVE-${s.sid.slice(0, 6).toUpperCase()}`,
      driverId: driver.id, driverName: driver.name, plate: driver.plate,
      receiveMinor: s.fareMinor, feeMinor: 0, debitMinor: s.fareMinor,
      senderWallet: s.sender?.id.replace(/^https:\/\//, '$') ?? 'Test wallet',
      status: s.status === 'completed' ? 'completed' : s.status === 'declined' ? 'cancelled' : 'failed',
      createdAt: Date.now(), simulated: false, example: false,
      live: { sid: s.sid, received: formatLive(s.received), debited: formatLive(s.quote?.debitAmount), incomingPayment: s.incomingPayment ?? '', outgoingPayment: s.outgoingPayment ?? '' },
    })
  }, [s, driver])

  const done = new Set(s?.steps.map((x) => x.name))
  const status = s?.status
  const ok = status === 'completed'
  const bad = status === 'failed' || status === 'declined'

  return (
    <AppScreen tone="paper">
      <AppBar title={t.live.title} />
      <div className="screen">
        <div className="screen__body">
          {(lost || !online) && <p className="note note--offline" role="status"><Icon name="alert" size={16} />{t.live.offline}</p>}
          {error && <p className="note note--error" role="alert">{error}</p>}
          {s?.status === 'failed' && s.error && <p className="note note--error" role="alert">{s.error}</p>}

          <div className={`outcome ${ok ? 'outcome--completed' : bad ? 'outcome--failed' : 'outcome--pending'}`}>
            <span className="outcome__icon">{ok ? <Icon name="check" size={28} strokeWidth={2.4} /> : bad ? <Icon name="alert" size={28} strokeWidth={2.2} /> : <span className="pulse" aria-hidden="true" />}</span>
            <h1 className="display t-d3">{ok ? t.live.done : status === 'declined' ? t.live.declined : status === 'failed' ? t.live.failed : t.live.waiting}</h1>
            <span className="live-tag"><Icon name="bolt" size={13} />{t.live.tag}</span>
          </div>

          {s && (
            <dl className="facts">
              {driver && <div><dt>{t.common.plate}</dt><dd><Plate plate={driver.plate} size="s" /></dd></div>}
              {driver && <div><dt>{t.result.to}</dt><dd>{shortName(driver.name)}</dd></div>}
              <div><dt>{t.live.debited}</dt><dd className="num">{formatLive(s.quote?.debitAmount)}</dd></div>
              <div><dt>{t.live.received}</dt><dd className="num">{formatLive(s.received)}</dd></div>
              {(s.passengers ?? 1) > 1 && <div><dt>{t.verify.people}</dt><dd className="num">{s.passengers}</dd></div>}
            </dl>
          )}

          <ol className="steps" aria-label={t.live.title}>
            {ORDER.map((name, i) => {
              const st = done.has(name) ? 'done' : !bad && ORDER.findIndex((n) => !done.has(n)) === i ? 'active' : 'todo'
              return (
                <li key={name} className={`step step--${st}`}>
                  <span className="step__dot" aria-hidden="true">{st === 'done' && <Icon name="check" size={12} strokeWidth={3} />}</span>
                  <span className="step__label">{t.live.steps[name]}</span>
                </li>
              )
            })}
          </ol>

          {s?.incomingPayment && (
            <details className="tech">
              <summary>{t.live.proof}</summary>
              <dl>
                <div><dt>sender</dt><dd className="mono">{s.sender?.id}</dd></div>
                <div><dt>receiver</dt><dd className="mono">{s.receiver?.id}</dd></div>
                <div><dt>incomingPayment</dt><dd className="mono">{s.incomingPayment}</dd></div>
                {s.outgoingPayment && <div><dt>outgoingPayment</dt><dd className="mono">{s.outgoingPayment}</dd></div>}
                <div><dt>quote.debitAmount</dt><dd className="mono">{fmt('{v}', { v: formatLive(s.quote?.debitAmount) })}</dd></div>
              </dl>
            </details>
          )}
        </div>
        <ActionBar>
          <Button block to="/" variant={ok ? 'primary' : 'secondary'}>{t.common.done}</Button>
          <Button block variant="secondary" to="/pay" icon="scan">{t.result.newPayment}</Button>
        </ActionBar>
      </div>
    </AppScreen>
  )
}
