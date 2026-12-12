import { useEffect, useMemo, useState } from 'react'
import { fmt, useT } from '../../i18n'
import { SENDER_WALLETS, shortName } from '../../lib/domain'
import { feeFor, formatEtb } from '../../lib/money'
import { navigate, Redirect } from '../../lib/router'
import { allDrivers, useAppState } from '../../lib/store'
import { prepareQuote, senderWallet, setDraft, startConsent, useDraft, type Draft } from '../../lib/paymentFlow'
import type { Outcome } from '../../lib/openPayments'
import { ActionBar, AppBar, AppScreen, OfflineNote } from '../../components/chrome'
import { liveDriverWallet, savePassengerWallet, savedPassengerWallet, startLive, useLiveHealth } from '../../lib/live'
import { Icon } from '../../components/Icon'
import { Button, Plate, SimulatedTag, TextField } from '../../components/ui'
import { AmountHero, Breakdown, WalletOption } from './views'

function useCountdown(until?: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const left = until ? Math.max(0, until - now) : 0
  const m = Math.floor(left / 60000)
  const s = Math.floor((left % 60000) / 1000)
  return { left, label: `${m}:${s.toString().padStart(2, '0')}` }
}

export function ReviewPage({ driverId }: { driverId: string }) {
  const t = useT()
  const state = useAppState()
  const drivers = useMemo(() => allDrivers(state), [state])
  const driver = drivers.find((d) => d.id === driverId)
  const draft = useDraft()
  const health = useLiveHealth()
  const [mode, setMode] = useState<'sim' | 'live'>('sim')
  const [payerInput, setPayer] = useState<string | null>(null)
  const payer = payerInput ?? (savedPassengerWallet() || health?.demoPassengerWallet || '')
  const [liveBusy, setLiveBusy] = useState(false)
  const [liveError, setLiveError] = useState<string | null>(null)

  // Quote on arrival and whenever the wallet changes.
  useEffect(() => {
    if (draft && driver && draft.driverId === driver.id && !draft.quote) setDraft(prepareQuote(draft, drivers))
  }, [draft, driver, drivers])

  const { left, label } = useCountdown(draft?.quote?.expiresAt)

  if (!draft || !driver || draft.driverId !== driverId) return <Redirect to={`/pay/${driverId}`} />

  const update = (patch: Partial<Draft>, requote = false) => {
    const next = { ...draft, ...patch }
    setDraft(requote ? prepareQuote(next, drivers) : next)
  }
  const wallet = senderWallet(draft.walletId)
  const q = draft.quote
  const expired = !!q && left === 0

  const driverWallet = liveDriverWallet(driver, health)
  const live = mode === 'live'

  const proceedLive = async () => {
    if (!driverWallet || !payer.trim() || liveBusy) return
    setLiveBusy(true)
    setLiveError(null)
    try {
      savePassengerWallet(payer.trim())
      const { redirect } = await startLive({ driverWallet, passengerWallet: payer.trim(), fareMinor: draft.fareMinor, driverId: driver.id, passengers: draft.passengers ?? 1 })
      window.location.assign(redirect) // the passenger approves inside their own wallet
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : String(e))
      setLiveBusy(false)
    }
  }

  const proceed = () => {
    if (!q || expired) return
    setDraft(startConsent(draft))
    navigate(`/pay/${driver.id}/consent`)
  }

  return (
    <AppScreen>
      <AppBar back={`/pay/${driver.id}`} title={t.review.title} />
      <div className="screen">
        <div className="screen__body">
          <OfflineNote text={t.verify.offline} />
          {health?.configured && (
            <fieldset className="group">
              <legend className="group__title">{t.live.mode}</legend>
              <div className="segmented__track">
                {([['sim', t.live.simulated], ['live', t.live.testnet]] as const).map(([v, l]) => (
                  <button key={v} type="button" className={`segmented__opt${mode === v ? ' is-on' : ''}`} aria-pressed={mode === v} onClick={() => setMode(v)}>{l}</button>
                ))}
              </div>
            </fieldset>
          )}
          {live ? (
            <>
              <div className="review-head">
                <AmountHero minor={draft.fareMinor} caption={<>{t.review.driverGets}</>} />
                <p className="review-head__to">{fmt(t.result.paidTo, { name: shortName(driver.name) })} <Plate plate={driver.plate} size="s" /></p>
              </div>
              <p className="note note--example"><Icon name="bolt" size={16} />{t.live.testnetNote}</p>
              {!driverWallet ? <p className="note note--error">{t.live.noDriverWallet}</p> : (
                <TextField label={t.live.walletLabel} hint={t.live.walletHint} value={payer} onChange={(e) => setPayer(e.target.value)} autoComplete="off" spellCheck={false} inputMode="url" placeholder="$ilp.interledger-test.dev/you" />
              )}
              {liveError && <p className="note note--error" role="alert">{liveError}</p>}
            </>
          ) : (<>
          <div className="review-head">
            {q && <AmountHero minor={q.debitAmount.value} caption={<>{t.review.youPay}</>} />}
            <p className="review-head__to">
              {fmt(t.result.paidTo, { name: shortName(driver.name) })} <Plate plate={driver.plate} size="s" />
            </p>
          </div>

          <fieldset className="group">
            <legend className="group__title">{t.review.payWith}</legend>
            <div className="wallet-list">
              {SENDER_WALLETS.map((w) => (
                <WalletOption
                  key={w.id}
                  name="wallet"
                  wallet={w}
                  selected={w.id === draft.walletId}
                  feeMinor={feeFor(draft.fareMinor, w.feeBasisPoints)}
                  onSelect={() => update({ walletId: w.id }, true)}
                />
              ))}
            </div>
          </fieldset>

          {q && (
            <section className="group" aria-live="polite">
              <Breakdown receiveMinor={q.receiveAmount.value} feeMinor={q.debitAmount.value - q.receiveAmount.value} debitMinor={q.debitAmount.value} />
              <p className={`quote-timer${expired ? ' is-expired' : ''}`}>
                <Icon name="clock" size={15} />
                {expired ? t.review.expired : <>{fmt(t.review.quoteFrom, { wallet: wallet.label })} · {fmt(t.review.expiresIn, { time: label })}</>}
                {expired && <button type="button" className="text-link" onClick={() => update({}, true)}>{t.review.requote}</button>}
              </p>
            </section>
          )}

          <details className="demo">
            <summary><Icon name="bolt" size={15} />{t.review.demo}</summary>
            <fieldset className="demo__body">
              <legend className="t-small muted">{t.review.demoOutcome}</legend>
              {([['success', t.review.outcomeSuccess], ['declined', t.review.outcomeDeclined], ['timeout', t.review.outcomeTimeout]] as [Outcome, string][]).map(([v, l]) => (
                <label key={v} className="demo__opt">
                  <input type="radio" name="outcome" checked={draft.outcome === v} onChange={() => update({ outcome: v })} />
                  {l}
                </label>
              ))}
            </fieldset>
          </details>
          </>)}
        </div>
        {live ? (
          <ActionBar note={<span className="muted">{t.live.tag} · {formatEtb(draft.fareMinor)}</span>}>
            <Button block arrow onClick={proceedLive} loading={liveBusy} disabled={!driverWallet || !payer.trim()}>{liveBusy ? t.live.starting : t.live.continue}</Button>
          </ActionBar>
        ) : (
        <ActionBar note={<><SimulatedTag /> <span className="muted">{fmt(t.review.handoff, { wallet: wallet.label })}</span></>}>
          <Button block arrow onClick={proceed} disabled={!q || expired}>{fmt(t.review.continueTo, { wallet: wallet.label })}</Button>
        </ActionBar>
        )}
      </div>
    </AppScreen>
  )
}
