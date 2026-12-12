import { useEffect, useMemo, useRef, useState } from 'react'
import { fmt, locale, useLang, useT } from '../../i18n'
import { EXAMPLE_DRIVERS, shortName, type PaymentStatus, type Transaction } from '../../lib/domain'
import { earningsToday, exampleHistory } from '../../lib/examples'
import { formatEtb, formatValue } from '../../lib/money'
import { currentDriver, signInAsExample, signOut, transactionsFor, useAppState } from '../../lib/store'
import { AppBar, AppScreen, OfflineNote, toast } from '../../components/chrome'
import { Icon } from '../../components/Icon'
import { Mark } from '../../components/Brand'
import { Button, ExampleTag, Plate, SimulatedTag, StatusBadge } from '../../components/ui'

export function DriverHome() {
  const state = useAppState()
  const driver = currentDriver(state)
  return driver ? <Dashboard /> : <Welcome />
}

function Welcome() {
  const t = useT()
  const explore = () => {
    const d = EXAMPLE_DRIVERS[0]
    signInAsExample(d.id, exampleHistory(d))
  }
  return (
    <AppScreen tone="night">
      <AppBar tone="light" />
      <div className="screen on-dark driver-welcome">
        <div className="screen__body">
          <Mark size={64} variant="disc" className="driver-welcome__mark" />
          <h1 className="display t-d1">{t.driver.welcomeTitle}</h1>
          <p className="t-lead driver-welcome__lead">{t.driver.welcomeLead}</p>
          <ol className="driver-welcome__steps">
            <li><Icon name="user" size={20} />{t.register.you}</li>
            <li><Icon name="qr" size={20} />{t.qr.title}</li>
            <li><Icon name="wallet" size={20} />{t.drivers.b2}</li>
          </ol>
        </div>
        <div className="actionbar actionbar--dark">
          <div className="actionbar__row">
            <Button variant="light" block arrow to="/driver/register">{t.driver.register}</Button>
            <Button variant="ghost" block onClick={explore}>{t.driver.explore}</Button>
          </div>
        </div>
      </div>
    </AppScreen>
  )
}

type Filter = 'all' | PaymentStatus

function Dashboard() {
  const t = useT()
  const lang = useLang()
  const state = useAppState()
  const driver = currentDriver(state)!
  const txs = useMemo(() => transactionsFor(state, driver.id), [state, driver.id])
  const today = earningsToday(txs)
  const [filter, setFilter] = useState<Filter>('all')
  const [fresh, setFresh] = useState<string | null>(null)
  const seen = useRef<Set<string> | null>(null)

  // Announce payments that arrive while the dashboard is open (e.g. from the passenger tab).
  useEffect(() => {
    const done = txs.filter((x) => x.status === 'completed' && !x.example)
    if (seen.current) {
      const n = done.find((x) => !seen.current!.has(x.id))
      if (n) {
        toast(n.live ? `${t.driver.newPayment} · ${n.live.received} · ${t.live.tag}` : `${t.driver.newPayment} · ${formatEtb(n.receiveMinor)} · ${t.common.simulated}`, 'success')
        setFresh(n.id)
      }
    }
    seen.current = new Set(done.map((x) => x.id))
  }, [txs, t])

  const shown = filter === 'all' ? txs : txs.filter((x) => x.status === filter)
  const time = new Intl.DateTimeFormat(locale(lang), { hour: '2-digit', minute: '2-digit' })
  const day = new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'short' })
  const anyExample = txs.some((x) => x.example)

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: t.driver.filterAll },
    { id: 'completed', label: t.status.received },
    { id: 'pending', label: t.status.pending },
    { id: 'failed', label: t.status.failed },
    { id: 'cancelled', label: t.status.cancelled },
  ]

  return (
    <AppScreen>
      <AppBar />
      <div className="screen">
        <div className="screen__body dash">
          <OfflineNote text={t.driver.offline} />
          {(driver.example || anyExample) && (
            <p className="note note--example"><Icon name="info" size={16} />{t.driver.exampleBanner}</p>
          )}
          <section className="earn" aria-labelledby="earn-h">
            <div className="earn__top">
              <p className="earn__hello">{fmt(t.driver.greeting, { name: shortName(driver.name).split(' ')[0] })}</p>
              <SimulatedTag />
            </div>
            <h1 id="earn-h" className="earn__label">{t.driver.today}</h1>
            <p className="earn__value num"><span className="earn__cur">ETB</span>{formatValue(today.minor)}</p>
            <p className="earn__trips">{today.trips === 1 ? t.driver.trip : fmt(t.driver.trips, { n: today.trips })}</p>
            <div className="earn__actions">
              <Button variant="light" icon="qr" to="/driver/qr">{t.driver.showQr}</Button>
              <Button variant="ghost" icon="print" to="/driver/sticker">{t.driver.sticker}</Button>
            </div>
          </section>

          <section aria-labelledby="hist-h" className="history">
            <div className="history__head">
              <h2 id="hist-h" className="t-title">{t.driver.history}</h2>
            </div>
            <div className="tabs" role="group" aria-label={t.driver.history}>
              {filters.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} className="tab" onClick={() => setFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              {shown.length === 0 ? (
                <p className="empty-row">{txs.length === 0 ? t.driver.empty : t.driver.emptyFilter}</p>
              ) : (
                <ul className="tx-list">
                  {shown.map((x) => <TxRow key={x.id} tx={x} fresh={x.id === fresh} when={sameDay(x.createdAt) ? time.format(x.createdAt) : day.format(x.createdAt)} />)}
                </ul>
              )}
            </div>
          </section>

          <section className="profile" aria-labelledby="prof-h">
            <h2 id="prof-h" className="t-title">{t.driver.profile}</h2>
            <dl className="facts">
              <div><dt>{t.common.plate}</dt><dd><Plate plate={driver.plate} size="s" /></dd></div>
              <div><dt>{t.scan.codeLabel}</dt><dd className="mono">{driver.code}</dd></div>
              <div><dt>{t.common.walletAddress}</dt><dd className="mono">{driver.walletAddress.replace('https://', '$')}</dd></div>
            </dl>
            <Button variant="secondary" size="m" icon="logout" onClick={signOut}>{t.driver.signOut}</Button>
          </section>
        </div>
      </div>
    </AppScreen>
  )
}

const sameDay = (ts: number) => new Date(ts).toDateString() === new Date().toDateString()

function TxRow({ tx, when, fresh }: { tx: Transaction; when: string; fresh: boolean }) {
  return (
    <li className={`tx${fresh ? ' tx--fresh' : ''}`}>
      <span className={`tx__icon tx__icon--${tx.status}`} aria-hidden="true">
        <Icon name={tx.status === 'completed' ? 'arrowLeft' : tx.status === 'pending' ? 'clock' : tx.status === 'failed' ? 'alert' : 'x'} size={16} strokeWidth={2.2} />
      </span>
      <span className="tx__main">
        <span className={`tx__amount num${tx.status === 'completed' ? '' : ' is-muted'}`}>{formatEtb(tx.receiveMinor)}</span>
        <span className="tx__meta">{when} · {tx.senderWallet}{tx.example && <> · <ExampleTag /></>}</span>
      </span>
      <StatusBadge status={tx.status} receivedLabel />
    </li>
  )
}
