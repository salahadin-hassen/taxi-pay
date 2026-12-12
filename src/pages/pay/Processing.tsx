import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { navigate, Redirect } from '../../lib/router'
import { allDrivers, upsertTransaction, useAppState } from '../../lib/store'
import { PROCESS_STEPS, STEPS_DONE_BEFORE_PROCESSING, runPayment, setDraft, transactionFromDraft, useDraft } from '../../lib/paymentFlow'
import { AppScreen, OfflineNote } from '../../components/chrome'
import { Icon } from '../../components/Icon'
import { SimulatedTag } from '../../components/ui'
import { AmountHero } from './views'

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, reduced() ? Math.min(ms, 250) : ms))

export function ProcessingPage({ driverId }: { driverId: string }) {
  const t = useT()
  const state = useAppState()
  const driver = useMemo(() => allDrivers(state).find((d) => d.id === driverId), [state, driverId])
  const draft = useDraft()
  const [active, setActive] = useState(STEPS_DONE_BEFORE_PROCESSING)
  const [uncertain, setUncertain] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (started.current || !draft?.token || !draft.quote || !driver) return
    started.current = true
    const pending = transactionFromDraft(draft, driver, 'pending')
    upsertTransaction(pending) // the driver sees "pending" live
    setDraft({ ...draft, txId: pending.id })
    runPayment(draft, { wait, onStep: setActive, onUncertain: () => setUncertain(true) }).then((res) => {
      setActive(PROCESS_STEPS.length)
      upsertTransaction({
        ...pending,
        status: res.status,
        failureReason: res.status === 'failed' ? res.reason : undefined,
        ...(res.status === 'completed' && res.checkedAfterUncertain ? { failureReason: 'timeout' as const } : {}),
      })
      setTimeout(() => navigate(`/pay/result/${pending.id}`, { replace: true }), 450)
    })
  }, [draft, driver])

  if (!draft?.quote || !driver) return <Redirect to={`/pay/${driverId}`} />
  if (!draft.token) return <Redirect to={`/pay/${driverId}/review`} />

  return (
    <AppScreen tone="paper">
      <div className="screen processing" aria-busy="true">
        <div className="screen__body">
          <div className="processing__head">
            <span className={`pulse${uncertain ? ' pulse--warn' : ''}`} aria-hidden="true" />
            <h1 className="t-title">{uncertain ? t.processing.uncertainTitle : t.processing.title}</h1>
            <AmountHero minor={draft.quote.debitAmount.value} size="m" />
            <SimulatedTag size="m" />
          </div>
          <OfflineNote text={t.processing.offline} />
          {uncertain && <p className="processing__note" role="status"><Icon name="clock" size={16} />{t.processing.uncertain}</p>}
          <ol className="steps" aria-label={t.processing.title}>
            {PROCESS_STEPS.map((s, i) => {
              const st = i < active ? 'done' : i === active ? 'active' : 'todo'
              return (
                <li key={s} className={`step step--${st}`} aria-current={st === 'active' ? 'step' : undefined}>
                  <span className="step__dot" aria-hidden="true">{st === 'done' && <Icon name="check" size={12} strokeWidth={3} />}</span>
                  <span className="step__label">{t.processing.steps[s]}</span>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </AppScreen>
  )
}
