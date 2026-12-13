import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useT } from '../../i18n'
import { formatEtb, formatValue, parseEtb } from '../../lib/money'
import { navigate } from '../../lib/router'
import { allDrivers, useAppState } from '../../lib/store'
import { lookupDriver } from '../../lib/directory'
import type { Driver } from '../../lib/domain'
import { setDraft } from '../../lib/paymentFlow'
import { ActionBar, AppBar, AppScreen, OfflineNote } from '../../components/chrome'
import { Icon } from '../../components/Icon'
import { Button } from '../../components/ui'
import { DriverCard } from './views'
import { NotFound } from '../NotFound'

const QUICK = [1000, 1500, 2000, 2500, 3000]
const MIN = 100
const MAX = 500_000

/**
 * A taxi this phone has never seen (a sticker printed on someone else's phone)
 * is looked up in the shared directory first, then kept for offline use.
 */
export function VerifyPage({ driverId, presetMinor }: { driverId: string; presetMinor?: number }) {
  const t = useT()
  const state = useAppState()
  const driver = useMemo(() => allDrivers(state).find((d) => d.id === driverId), [state, driverId])
  const [missing, setMissing] = useState<string | null>(null)
  useEffect(() => {
    if (driver) return
    let on = true
    lookupDriver(driverId).then((d) => { if (on && !d) setMissing(driverId) })
    return () => { on = false }
  }, [driver, driverId])

  if (driver) return <VerifyForm key={driver.id} driver={driver} presetMinor={presetMinor} />
  if (missing === driverId) return <NotFound />
  return (
    <AppScreen>
      <AppBar back="/pay" title={t.verify.title} />
      <div className="screen"><div className="screen__body empty" role="status" aria-busy="true"><span className="pulse" aria-hidden="true" /><p className="muted">{t.verify.finding}</p></div></div>
    </AppScreen>
  )
}

function VerifyForm({ driver, presetMinor }: { driver: Driver; presetMinor?: number }) {
  const t = useT()
  // The fare comes from the sticker link or the driver's standard route fare: nobody types it at the roadside.
  const initial = presetMinor ?? driver?.fareMinor
  const [raw, setRaw] = useState(initial ? formatValue(initial).replace(/,/g, '') : '')
  const [people, setPeople] = useState(1)
  const [touched, setTouched] = useState(false)

  const minor = parseEtb(raw)
  const valid = minor !== null && minor >= MIN && minor <= MAX
  const showError = touched && raw !== '' && !valid

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!valid || minor === null) return
    setDraft({ driverId: driver.id, fareMinor: minor * people, passengers: people, walletId: 'wallet-a', outcome: 'success' })
    navigate(`/pay/${driver.id}/review`)
  }

  return (
    <AppScreen>
      <AppBar back="/pay" title={t.verify.title} />
      <form className="screen" onSubmit={submit} noValidate>
        <div className="screen__body">
          <OfflineNote text={t.verify.offline} />
          <DriverCard driver={driver} />
          <p className="verify__match"><Icon name="info" size={16} />{t.verify.match}</p>

          <div className={`fare${showError ? ' fare--error' : ''}`}>
            <label htmlFor="fare" className="fare__label">{initial && minor === initial ? t.verify.standard : t.verify.fare}</label>
            <div className="fare__input">
              <span className="fare__cur" aria-hidden="true">ETB</span>
              <input
                id="fare"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={raw}
                onChange={(e) => setRaw(e.target.value.replace(/[^\d.]/g, ''))}
                onBlur={() => setTouched(true)}
                aria-invalid={showError || undefined}
                aria-describedby="fare-desc"
              />
            </div>
            <p id="fare-desc" className="fare__desc" role={showError ? 'alert' : undefined}>
              {showError ? t.verify.fareError : initial && minor === initial ? t.verify.standardHint : t.verify.fareHint}
            </p>
            <div className="chips" role="group" aria-label={t.verify.fare}>
              {QUICK.map((q) => (
                <button key={q} type="button" className={`chip${minor === q ? ' is-on' : ''}`} aria-pressed={minor === q} onClick={() => { setRaw(String(q / 100)); setTouched(true) }}>
                  {q / 100}
                </button>
              ))}
            </div>
          </div>

          <div className="people">
            <span className="people__label" id="people-label">{t.verify.people}</span>
            <div className="people__stepper" role="group" aria-labelledby="people-label">
              <button type="button" className="icon-btn people__btn" onClick={() => setPeople((n) => Math.max(1, n - 1))} disabled={people <= 1} aria-label="−1">−</button>
              <output className="people__n num" aria-live="polite">{people}</output>
              <button type="button" className="icon-btn people__btn" onClick={() => setPeople((n) => Math.min(6, n + 1))} disabled={people >= 6} aria-label="+1">+</button>
            </div>
            {people > 1 && valid && minor !== null && <span className="people__total num">{t.verify.total} {formatEtb(minor * people)}</span>}
          </div>
        </div>
        <ActionBar note={<span className="muted">{t.verify.notMatch}</span>}>
          <Button type="submit" block arrow>{t.verify.review}</Button>
        </ActionBar>
      </form>
    </AppScreen>
  )
}
