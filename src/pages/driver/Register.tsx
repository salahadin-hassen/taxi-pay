import { useRef, useState, type FormEvent } from 'react'
import { fmt, useT } from '../../i18n'
import { isEthiopianMobile, isPlausiblePlate, normaliseWalletAddress, taxiIdFromPlate, type VehicleType } from '../../lib/domain'
import { navigate } from '../../lib/router'
import { parseEtb } from '../../lib/money'
import { getHealth, resolveWallet } from '../../lib/live'
import { allDrivers, getState, registerDriver } from '../../lib/store'
import { publishDriver } from '../../lib/directory'
import { ActionBar, AppBar, AppScreen, toast } from '../../components/chrome'
import { Icon } from '../../components/Icon'
import { Button, Checkbox, Segmented, TextField } from '../../components/ui'

type Form = { name: string; phone: string; vehicle: VehicleType; plate: string; route: string; fare: string; wallet: string; agree: boolean }
type Errors = Partial<Record<keyof Form, string>>

export function RegisterPage() {
  const t = useT()
  const [f, setF] = useState<Form>({ name: '', phone: '', vehicle: 'minibus', plate: '', route: '', fare: '', wallet: '', agree: false })
  const [walletCheck, setWalletCheck] = useState<{ tone: 'ok' | 'warn' | 'error' | 'busy'; text: string } | null>(null)

  // Onboarding check: resolve the wallet address on the real network and compare the name on it.
  const checkWallet = async () => {
    const url = normaliseWalletAddress(f.wallet)
    if (!url || !(await getHealth())) return setWalletCheck(null) // no server running: skip the check
    setWalletCheck({ tone: 'busy', text: t.register.walletChecking })
    try {
      const w = await resolveWallet(url)
      const owner = (w.publicName ?? '').trim()
      const first = f.name.trim().split(/\s+/)[0]?.toLowerCase()
      const matches = !owner || !first || owner.toLowerCase().includes(first)
      setWalletCheck(matches
        ? { tone: 'ok', text: fmt(t.register.walletOk, { name: owner || '—', asset: w.assetCode }) }
        : { tone: 'warn', text: fmt(t.register.walletMismatch, { name: owner }) })
    } catch {
      setWalletCheck({ tone: 'error', text: t.register.walletUnknown })
    }
  }
  const [errors, setErrors] = useState<Errors>({})
  const [submitted, setSubmitted] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const summaryRef = useRef<HTMLDivElement>(null)

  const validate = (v: Form): Errors => {
    const e: Errors = {}
    if (v.name.trim().length < 2) e.name = t.register.errName
    if (!isEthiopianMobile(v.phone)) e.phone = t.register.errPhone
    if (!isPlausiblePlate(v.plate)) e.plate = t.register.errPlate
    if (!normaliseWalletAddress(v.wallet)) e.wallet = t.register.errWallet
    if (!v.agree) e.agree = t.register.errAgree
    return e
  }

  const set = <K extends keyof Form>(k: K, val: Form[K]) => {
    const next = { ...f, [k]: val }
    setF(next)
    if (submitted) setErrors(validate(next))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    const errs = validate(f)
    setErrors(errs)
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    const plate = f.plate.trim().toUpperCase()
    const others = allDrivers(getState()).filter((d) => d.example || d.plate !== plate)
    const taken = others.map((d) => d.id)
    setPublishing(true)
    // Publish to the shared directory so any passenger's phone can find this taxi.
    // A code another wallet already holds gets the next letter (TX-0142B). Offline: keep it on this phone and publish later.
    for (let attempt = 0; attempt < 6; attempt++) {
      const { id, code } = taxiIdFromPlate(plate, taken)
      const driver = {
        id, code,
        name: f.name.trim(),
        phone: f.phone.replace(/[\s-]/g, ''),
        vehicle: f.vehicle,
        plate,
        route: f.route.trim() || undefined,
        fareMinor: parseEtb(f.fare) ?? undefined,
        walletAddress: normaliseWalletAddress(f.wallet)!,
        example: false,
      }
      const result = await publishDriver(driver)
      if (result === 'taken') { taken.push(id); continue }
      registerDriver(driver)
      break
    }
    setPublishing(false)
    toast(t.qr.title, 'success')
    navigate('/driver/qr')
  }

  const count = Object.keys(errors).length

  return (
    <AppScreen>
      <AppBar back="/driver" title={t.register.title} />
      <form className="screen" onSubmit={submit} noValidate>
        <div className="screen__body form">
          <p className="t-lead muted">{t.register.lead}</p>
          {submitted && count > 0 && (
            <div ref={summaryRef} tabIndex={-1} className="note note--error" role="alert">
              <Icon name="alert" size={16} />{fmt(t.register.errSummary, { n: count })}
            </div>
          )}

          <fieldset className="form__group">
            <legend className="form__legend">{t.register.you}</legend>
            <TextField label={t.register.name} hint={t.register.nameHint} autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} error={errors.name} />
            <TextField label={t.register.phone} hint={t.register.phoneHint} type="tel" inputMode="tel" autoComplete="tel" placeholder="0911 234 567" value={f.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} />
          </fieldset>

          <fieldset className="form__group">
            <legend className="form__legend">{t.register.vehicle}</legend>
            <Segmented
              legend={t.register.type}
              name="vehicle"
              value={f.vehicle}
              onChange={(v) => set('vehicle', v)}
              options={[{ value: 'minibus', label: t.common.minibus, icon: 'minibus' }, { value: 'bajaj', label: t.common.bajaj, icon: 'bajaj' }]}
            />
            <TextField label={t.register.plate} hint={t.register.plateHint} placeholder="3-A 01422" autoCapitalize="characters" value={f.plate} onChange={(e) => set('plate', e.target.value)} error={errors.plate} />
            <TextField label={t.register.route} placeholder={t.register.routePlaceholder} value={f.route} onChange={(e) => set('route', e.target.value)} />
            <TextField label={t.register.fare} hint={t.register.fareHint} inputMode="decimal" placeholder="15" prefix="ETB" value={f.fare} onChange={(e) => set('fare', e.target.value.replace(/[^\d.]/g, ''))} />
          </fieldset>

          <fieldset className="form__group">
            <legend className="form__legend">{t.register.payments}</legend>
            <TextField label={t.register.wallet} hint={t.register.walletHint} placeholder="$wallet.example/your-name" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url" value={f.wallet} onChange={(e) => { set('wallet', e.target.value); setWalletCheck(null) }} onBlur={checkWallet} error={errors.wallet} />
            {walletCheck && <p className={`wallet-check wallet-check--${walletCheck.tone}`} role="status"><Icon name={walletCheck.tone === 'ok' ? 'check' : walletCheck.tone === 'busy' ? 'clock' : 'alert'} size={15} />{walletCheck.text}</p>}
            <Checkbox label={t.register.agree} checked={f.agree} onChange={(v) => set('agree', v)} error={errors.agree} />
          </fieldset>
        </div>
        <ActionBar>
          <Button type="submit" block arrow loading={publishing} disabled={publishing}>{t.register.submit}</Button>
        </ActionBar>
      </form>
    </AppScreen>
  )
}
