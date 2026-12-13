import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { fmt, useLang, useT } from '../../i18n'
import { EXAMPLE_DRIVERS, SENDER_WALLETS } from '../../lib/domain'
import { feeFor, formatEtb, formatValue } from '../../lib/money'
import { payLink } from '../../lib/qr'
import { Link } from '../../lib/router'
import { prefersReducedMotion, useCountUp, useInView, useParallax, useReveal } from '../../lib/motion'
import { LangSwitch, Sheet } from '../../components/chrome'
import { Logo } from '../../components/Brand'
import { Icon } from '../../components/Icon'
import { QRCode } from '../../components/QRCode'
import { Sticker } from '../../components/Sticker'
import { Button, SimulatedTag } from '../../components/ui'
import { Breakdown, ConsentView, DriverCard, ReceiptHead } from '../pay/views'

const example = EXAMPLE_DRIVERS[0]
const exampleLink = payLink(example, 'https://taxipay.example')
const stagger = (i: number) => ({ '--i': i }) as CSSProperties

function Photo({ name, sizes, alt, className, widths, priority }: { name: string; sizes: string; alt: string; className?: string; widths: [number, number]; priority?: boolean }) {
  const set = (ext: string) => widths.map((w) => `/img/${name}-${w}.${ext} ${w}w`).join(', ')
  return (
    <picture className={className}>
      <source type="image/webp" srcSet={set('webp')} sizes={sizes} />
      <img src={`/img/${name}-${widths[1]}.jpg`} srcSet={set('jpg')} sizes={sizes} alt={alt} decoding="async" fetchPriority={priority ? 'high' : 'auto'} loading={priority ? 'eager' : 'lazy'} />
    </picture>
  )
}

/* ── Navigation ──────────────────────────────────────────── */
function Nav() {
  const t = useT()
  const [solid, setSolid] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    let raf = 0
    const update = () => {
      raf = 0
      const y = window.scrollY
      setSolid(y > window.innerHeight * 0.75)
      // Tuck the bar away while reading downwards; bring it back on any scroll up.
      if (Math.abs(y - last) > 6) { setHidden(y > last && y > window.innerHeight); last = y }
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll) }
  }, [])
  const links = [
    ['#how', t.nav.how],
    ['#drivers', t.nav.drivers],
    ['#protocol', t.nav.protocol],
    ['#safety', t.nav.safety],
    ['#ussd', t.nav.ussd],
  ] as const
  return (
    <>
      <header className={`nav${solid ? ' nav--solid' : ''}${hidden && !open ? ' nav--hidden' : ''}`} onFocus={() => setHidden(false)}>
        <div className="nav__inner">
          <a href="#top" className="nav__logo" aria-label="TaxiPay Jimma"><Logo size={30} tone={solid ? 'ink' : 'light'} showPlace /></a>
          <nav className="nav__links" aria-label="Primary">
            {links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          </nav>
          <div className="nav__end">
            <LangSwitch tone={solid ? 'ink' : 'light'} />
            <Button size="m" variant={solid ? 'primary' : 'light'} to="/pay" className="nav__cta">{t.nav.pay}</Button>
            <button type="button" className="icon-btn nav__menu" aria-label={t.common.menu} aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" size={22} /></button>
          </div>
        </div>
      </header>
      <Sheet open={open} onClose={() => setOpen(false)} title={t.common.menu} variant="full">
        <nav className="menu on-dark" aria-label="Mobile">
          {links.map(([href, label], i) => <a key={href} href={href} className="menu__link display" style={stagger(i)} onClick={() => setOpen(false)}>{label}</a>)}
          <Link to="/driver" className="menu__link display" style={stagger(links.length)} onClick={() => setOpen(false)}>{t.nav.driverApp}</Link>
          <div className="menu__foot">
            <LangSwitch tone="light" />
            <Button variant="light" block arrow to="/pay" onClick={() => setOpen(false)}>{t.nav.pay}</Button>
          </div>
        </nav>
      </Sheet>
    </>
  )
}

/* ── Hero ─────────────────────────────────────────────────── */
function Hero() {
  const t = useT()
  const ref = useRef<HTMLElement>(null)
  useParallax(ref)
  return (
    <section ref={ref} className="hero on-dark" id="top" aria-labelledby="hero-title">
      <Photo
        name="fare-scan"
        widths={[800, 1248]}
        sizes="(min-width: 1024px) 54vw, 100vw"
        alt={t.hero.photoAlt}
        className="hero__photo"
        priority
      />
      <div className="hero__shade" aria-hidden="true" />
      <div className="hero__inner">
        <div className="hero__copy">
          <p className="hero__kicker enter" style={stagger(0)}><span aria-hidden="true" className="hero__rule" />{t.hero.built}</p>
          <h1 id="hero-title" className="display t-hero hero__title">
            <span className="ln"><span className="enter" style={stagger(1)}>{t.hero.titleA}</span></span>
            <span className="ln"><em className="enter" style={stagger(2)}>{t.hero.titleB}</em></span>
          </h1>
        </div>
        <div className="hero__foot">
          <p className="t-lead hero__lead enter" style={stagger(4)}>{t.hero.lead}</p>
          <div className="hero__ctas enter" style={stagger(5)}>
            <Button variant="light" arrow to="/pay">{t.hero.ctaPay}</Button>
            <Button variant="secondary" to="/driver">{t.hero.ctaDriver}</Button>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ── Statement ───────────────────────────────────────────── */
function Statement() {
  const t = useT()
  const ref = useRef<HTMLElement>(null)
  useParallax(ref)
  const points = [
    ['cash', t.statement.p1t, t.statement.p1],
    ['wallet', t.statement.p2t, t.statement.p2],
    ['shield', t.statement.p3t, t.statement.p3],
  ] as const
  return (
    <section ref={ref} className="statement wrap" aria-label={t.statement.p1t}>
      <div className="statement__lead">
        <p className="display t-d2 statement__text" data-reveal>
          {t.statement.textA}<em>{t.statement.textB}</em>
        </p>
        <figure className="statement__visual" data-reveal style={stagger(1)}>
          <picture className="statement__notes">
            <source type="image/webp" srcSet="/img/birr-notes-900.webp 900w, /img/birr-notes-1800.webp 1800w" sizes="(min-width: 1024px) 760px, 110vw" />
            <img src="/img/birr-notes-900.png" alt={t.statement.photoAlt} width={1400} height={1000} loading="lazy" decoding="async" />
          </picture>
          <figcaption className="t-caption muted">{t.statement.photoCaption}</figcaption>
        </figure>
      </div>
      <ul className="statement__points">
        {points.map(([icon, title, body], i) => (
          <li key={title} data-reveal style={stagger(i)}>
            <Icon name={icon} size={22} />
            <h3>{title}</h3>
            <p>{body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ── Product: four taps ──────────────────────────────────── */
const CANVAS_W = 375

function PhoneShot({ children, tone = 'ivory' }: { children: ReactNode; tone?: 'ivory' | 'paper' | 'night' }) {
  return (
    <div className="phone" aria-hidden="true">
      <div className={`phone__screen phone__screen--${tone}`}>
        <span className="phone__notch" />
        <div className="phone__canvas" style={{ width: CANVAS_W }}>{children}</div>
      </div>
    </div>
  )
}

type ShotProps = { active: boolean }

function ShotScan({ active }: ShotProps) {
  const t = useT()
  return (
    <PhoneShot tone="night">
      <div className={`shot shot--scan on-dark${active ? ' is-playing' : ''}`}>
        <p className="shot__title">{t.scan.title}</p>
        <div className="viewfinder is-demo">
          <span className="viewfinder__c viewfinder__c--tl" /><span className="viewfinder__c viewfinder__c--tr" />
          <span className="viewfinder__c viewfinder__c--bl" /><span className="viewfinder__c viewfinder__c--br" />
          <div className="shot__qr"><QRCode value={exampleLink} label="" size={170} /></div>
          <span className="viewfinder__sweep" />
        </div>
        <p className="scan__hint">{t.scan.hint}</p>
        <p className="shot__found"><Icon name="check" size={16} strokeWidth={2.4} />{example.code} · {example.plate}</p>
      </div>
    </PhoneShot>
  )
}

function ShotCheck({ active }: ShotProps) {
  const t = useT()
  const minor = useCountUp(1500, active, 1100)
  return (
    <PhoneShot>
      <div className={`shot${active ? ' is-playing' : ''}`}>
        <p className="shot__title shot__title--ink">{t.review.title}</p>
        <DriverCard driver={example} compact />
        <div className="amount amount--l">
          <p className="amount__value num"><span className="amount__cur">ETB</span>{formatValue(minor)}</p>
          <p className="amount__caption">{t.verify.fare}</p>
        </div>
        <Breakdown receiveMinor={1500} feeMinor={0} debitMinor={1500} />
        <span className="shot__btn shot__tap">{fmt(t.review.continueTo, { wallet: 'Wallet A' })}</span>
      </div>
    </PhoneShot>
  )
}

function ShotConfirm({ active }: ShotProps) {
  return (
    <PhoneShot tone="paper">
      <div className={`shot shot--consent${active ? ' is-playing' : ''}`}><ConsentView walletLabel="Wallet A" debitMinor={1500} driver={example} /></div>
    </PhoneShot>
  )
}

function ShotDone({ active }: ShotProps) {
  const t = useT()
  return (
    <PhoneShot tone="paper">
      {/* re-mount on activation so the check mark pops each time */}
      <div className={`shot${active ? ' is-playing' : ''}`} key={active ? 'on' : 'off'}>
        <ReceiptHead minor={1500} driver={example} />
        <dl className="facts">
          <div><dt>{t.common.plate}</dt><dd><span className="plate plate--s">{example.plate}</span></dd></div>
          <div><dt>{t.result.from}</dt><dd>Wallet A</dd></div>
          <div><dt>{t.result.ref}</dt><dd className="mono">TP-SIM-0001</dd></div>
        </dl>
      </div>
    </PhoneShot>
  )
}

const SHOTS = [ShotScan, ShotCheck, ShotConfirm, ShotDone]
const isDesktop = () => window.matchMedia('(min-width: 1024px)').matches

function HowItWorks() {
  const t = useT()
  const steps = [
    { title: t.how.s1t, body: t.how.s1 },
    { title: t.how.s2t, body: t.how.s2 },
    { title: t.how.s3t, body: t.how.s3 },
    { title: t.how.s4t, body: t.how.s4 },
  ]
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const list = useRef<HTMLOListElement>(null)
  const section = useRef<HTMLElement>(null)
  const visible = useInView(section)

  // Desktop: the step in the middle of the viewport drives the phone.
  useEffect(() => {
    if (!isDesktop()) return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))),
      { rootMargin: '-45% 0px -45% 0px' },
    )
    refs.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [])

  // Mobile: a swipeable carousel; the card nearest the start edge is active.
  useEffect(() => {
    const el = list.current
    if (!el) return
    let raf = 0
    const onScroll = () => {
      if (isDesktop() || raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const card = el.children[0] as HTMLElement | undefined
        if (!card) return
        const step = card.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0)
        setActive(Math.max(0, Math.min(steps.length - 1, Math.round(el.scrollLeft / step))))
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', onScroll) }
  }, [steps.length])

  const go = useCallback((i: number) => {
    const target = refs.current[i]
    const el = list.current
    if (!target || !el) return
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
    if (isDesktop()) target.scrollIntoView({ block: 'center', behavior })
    else el.scrollTo({ left: target.offsetLeft - el.offsetLeft, behavior })
    setActive(i)
  }, [])

  return (
    <section id="how" ref={section} className="how" aria-labelledby="how-title">
      <div className="wrap how__grid">
        <div className="how__text">
          <header className="how__head" data-reveal>
            <h2 id="how-title" className="display t-d1">{t.how.title}</h2>
            <p className="t-lead muted">{t.how.lead}</p>
          </header>
          <ol ref={list} className="how__steps" style={{ '--progress': (active + 1) / steps.length } as CSSProperties}>
            {steps.map((s, i) => {
              const Shot = SHOTS[i]
              return (
                <li key={i} data-i={i} ref={(el) => { refs.current[i] = el }} className={`how__step${active === i ? ' is-active' : ''}`} aria-current={active === i ? 'step' : undefined}>
                  <span className="how__num display" aria-hidden="true">{i + 1}</span>
                  <div>
                    <h3 className="t-title"><button type="button" className="how__btn" onClick={() => go(i)}>{s.title}</button></h3>
                    <p className="muted">{s.body}</p>
                  </div>
                  <div className="how__inline-shot"><Shot active={visible && active === i} /></div>
                </li>
              )
            })}
          </ol>
          <div className="how__dots" role="group" aria-label={t.how.title}>
            {steps.map((s, i) => (
              <button key={i} type="button" className="how__dot" aria-label={s.title} aria-pressed={active === i} onClick={() => go(i)} />
            ))}
          </div>
          <Button arrow to="/pay" className="how__try">{t.how.try}</Button>
        </div>
        <div className="how__stage" aria-hidden="true">
          <div className="how__sticky">
            {SHOTS.map((Shot, i) => (
              <div key={i} className={`how__frame${active === i ? ' is-active' : ''}`}><Shot active={visible && active === i} /></div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ── Live demo: both sides of one payment ────────────────── */
const FARES = [1000, 1500, 2000, 2500]
type DemoPhase = 'idle' | 'paying' | 'flying' | 'done'
type WalletId = 'wallet-a' | 'wallet-b'

function LiveDemo() {
  const t = useT()
  const [fare, setFare] = useState(1500)
  const [walletId, setWalletId] = useState<WalletId>('wallet-a')
  const [phase, setPhase] = useState<DemoPhase>('idle')
  const [log, setLog] = useState<{ id: number; minor: number; wallet: string }[]>([])
  const timers = useRef<number[]>([])
  const wallet = SENDER_WALLETS.find((w) => w.id === walletId) ?? SENDER_WALLETS[0]
  const fee = feeFor(fare, wallet.feeBasisPoints)
  const total = log.reduce((s, x) => s + x.minor, 0)
  const shownTotal = useCountUp(total, true, 900)
  const busy = phase === 'paying' || phase === 'flying'

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const pay = () => {
    if (busy) return
    const fast = prefersReducedMotion()
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, fast ? Math.min(ms, 60) : ms))
    setPhase('paying')
    at(1100, () => setPhase('flying'))
    at(2000, () => {
      setPhase('done')
      setLog((l) => [{ id: Date.now(), minor: fare, wallet: wallet.label }, ...l].slice(0, 3))
    })
  }
  const change = (fn: () => void) => { fn(); if (phase === 'done') setPhase('idle') }

  return (
    <section className="demo-sec" aria-labelledby="demo-title">
      <div className="wrap demo-sec__grid">
        <header className="demo-sec__head" data-reveal>
          <h2 id="demo-title" className="display t-d1">{t.demo.title}</h2>
          <p className="t-lead muted">{t.demo.lead}</p>
          <p className="demo-sec__note"><SimulatedTag /> {t.demo.note}</p>
        </header>

        <div className={`duo duo--${phase}`} data-reveal style={stagger(1)}>
          <div className="duo__phone">
            <p className="duo__label">{t.demo.passenger}</p>
            <div className="duo__screen">
              <div className="duo__to">
                <span className="avatar avatar--ink" style={{ width: 34, height: 34, fontSize: 12 }}>AK</span>
                <span className="duo__to-text"><strong>{example.name}</strong><span className="plate plate--s">{example.plate}</span></span>
              </div>
              <fieldset className="duo__field" disabled={busy}>
                <legend>{t.demo.fare}</legend>
                <div className="duo__chips">
                  {FARES.map((f) => (
                    <button key={f} type="button" className={`chip${fare === f ? ' is-on' : ''}`} aria-pressed={fare === f} onClick={() => change(() => setFare(f))}>{f / 100}</button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="duo__field" disabled={busy}>
                <legend>{t.review.payWith}</legend>
                <div className="segmented__track">
                  {SENDER_WALLETS.map((w) => (
                    <button key={w.id} type="button" className={`segmented__opt${walletId === w.id ? ' is-on' : ''}`} aria-pressed={walletId === w.id} onClick={() => change(() => setWalletId(w.id as WalletId))}>{w.label}</button>
                  ))}
                </div>
              </fieldset>
              <dl className="duo__sum">
                <div><dt>{t.review.feeExample}</dt><dd className="num">{fee ? formatEtb(fee) : t.review.noFee}</dd></div>
                <div><dt>{t.review.youPay}</dt><dd className="num">{formatEtb(fare + fee)}</dd></div>
              </dl>
              <button type="button" className="duo__pay" onClick={pay} disabled={busy}>
                <span aria-live="polite" className="duo__pay-text">
                  {phase === 'paying' ? <><span className="btn__spinner" />{fmt(t.demo.paying, { wallet: wallet.label.slice(-1) })}</>
                    : phase === 'flying' ? <><span className="btn__spinner" />{t.processing.steps.settle}</>
                    : phase === 'done' ? <><Icon name="check" size={18} strokeWidth={2.4} />{t.demo.paid} · {t.demo.again}</>
                    : fmt(t.demo.pay, { amount: formatEtb(fare + fee) })}
                </span>
              </button>
            </div>
          </div>

          <div className="duo__rail" aria-hidden="true">
            <span className="duo__line"><span className="duo__packet">{formatValue(fare)}</span></span>
            <span className="duo__rail-label">Interledger</span>
          </div>

          <div className="duo__phone duo__phone--driver">
            <p className="duo__label">{t.demo.driver}</p>
            <div className="duo__screen duo__screen--night">
              <div className="duo__earn">
                <span className="duo__earn-label">{t.driver.today}</span>
                <span className="duo__earn-value num"><small>ETB</small>{formatValue(shownTotal)}</span>
              </div>
              <ul className="duo__log" aria-live="polite">
                {log.length === 0 && <li className="duo__empty">{t.demo.empty}</li>}
                {log.map((x) => (
                  <li key={x.id} className="duo__tx">
                    <span className="duo__tx-icon"><Icon name="arrowLeft" size={14} strokeWidth={2.4} /></span>
                    <span className="duo__tx-main"><strong className="num">{formatEtb(x.minor)}</strong><small>{x.wallet}</small></span>
                    <span className="duo__tx-badge">{t.demo.received}</span>
                  </li>
                ))}
              </ul>
              <span className="duo__sim"><SimulatedTag /></span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ── Drivers ─────────────────────────────────────────────── */
function Drivers() {
  const t = useT()
  const ref = useRef<HTMLElement>(null)
  useParallax(ref)
  // One orchestrated moment: when the livery comes into view the stripe runs
  // across and the sticker is pressed onto the body.
  const applied = useInView(ref, '0px 0px -30% 0px', true)
  return (
    <section id="drivers" ref={ref} className="livery" data-applied={applied ? '' : undefined} aria-labelledby="drivers-title">
      <div className="livery__upper">
        <div className="livery__head wrap">
          <h2 id="drivers-title" className="display t-d1">{t.drivers.title}</h2>
        </div>
        <picture className="livery__photo">
          <source type="image/webp" srcSet="/img/minibus-wide-1280.webp 1280w, /img/minibus-wide-2400.webp 2400w" sizes="(min-width: 1024px) 58vw, 100vw" />
          <img src="/img/minibus-wide-1280.jpg" srcSet="/img/minibus-wide-1280.jpg 1280w, /img/minibus-wide-2400.jpg 2400w" sizes="(min-width: 1024px) 58vw, 100vw" alt="A blue-and-white minibus taxi driving towards the camera on a wide road in Addis Ababa" loading="lazy" decoding="async" />
        </picture>
      </div>
      <div className="livery__stripe" aria-hidden="true" />
      <div className="livery__lower">
        <div className="livery__body wrap">
          <div className="livery__copy on-dark">
            <p className="t-lead" data-reveal>{t.drivers.lead}</p>
            <ul className="ticks">
              {[t.drivers.b1, t.drivers.b2, t.drivers.b3].map((b, i) => <li key={b} data-reveal style={stagger(i + 1)}><Icon name="check" size={18} strokeWidth={2.2} />{b}</li>)}
            </ul>
            <div data-reveal style={stagger(4)}><Button variant="light" arrow to="/driver">{t.drivers.cta}</Button></div>
          </div>
          <div className="livery__sticker">
            <Sticker driver={example} link={exampleLink} />
          </div>
          <p className="livery__credit t-caption">{t.drivers.photoCaption}</p>
        </div>
      </div>
    </section>
  )
}

/* ── Protocol ────────────────────────────────────────────── */
/*
 * The protocol as a rail map. Four lanes: TaxiPay (the app layer) on top,
 * then the passenger's wallet, the Interledger track and the driver's wallet.
 * Each step is a station. Dashed lines are messages; the one solid line is
 * money moving, and it never touches the TaxiPay lane. That is the claim of
 * the section, drawn rather than stated.
 */
const LANES = ['app', 'passenger', 'ilp', 'driver'] as const
type Lane = (typeof LANES)[number]
const PROTOCOL_EDGES: { from: Lane; to: Lane; value?: true }[] = [
  { from: 'app', to: 'driver' },            // 1 resolve the driver's wallet address
  { from: 'app', to: 'driver' },            // 2 create the incoming payment
  { from: 'app', to: 'passenger' },         // 3 ask the passenger's wallet for a quote
  { from: 'app', to: 'passenger' },         // 4 hand over to the wallet for consent
  { from: 'passenger', to: 'driver', value: true }, // 5 value settles over Interledger
  { from: 'driver', to: 'app' },            // 6 webhook back to the app
]

type Orient = 'h' | 'v'
const RAIL = {
  h: { w: 1200, h: 340, lane: { app: 40, passenger: 140, ilp: 218, driver: 296 }, start: 210, end: 1200, divider: 90 },
  v: { w: 360, h: 660, lane: { app: 168, passenger: 228, ilp: 280, driver: 332 }, start: 160, end: 660, divider: 0 },
} as const
function stepPos(o: Orient, i: number) {
  const g = RAIL[o]
  const col = (g.end - g.start) / PROTOCOL_EDGES.length
  return g.start + col * (i + 0.5)
}
function railPt(o: Orient, i: number, lane: Lane): [number, number] {
  const s = stepPos(o, i), l = RAIL[o].lane[lane]
  return o === 'h' ? [s, l] : [l, s]
}

function RailMap({ o, step }: { o: Orient; step: number | null }) {
  const g = RAIL[o]
  const line = (lane: Lane, off = 0) => {
    const l = g.lane[lane] + off
    return o === 'h' ? { x1: g.start - 10, y1: l, x2: g.end, y2: l } : { x1: l, y1: g.start - 10, x2: l, y2: g.end }
  }
  const col = (g.end - g.start) / PROTOCOL_EDGES.length
  const band = step === null ? null : o === 'h'
    ? { x: stepPos(o, step) - col / 2, y: 0, width: col, height: g.h }
    : { x: 0, y: stepPos(o, step) - col / 2, width: g.w, height: col }
  return (
    <svg className={`railmap railmap--${o}`} viewBox={`0 0 ${g.w} ${g.h}`} aria-hidden="true" focusable="false">
      {band && <rect className="railmap__band" {...band} />}
      <line className="railmap__lane railmap__lane--app" {...line('app')} />
      <line className="railmap__lane" {...line('passenger')} />
      <line className="railmap__track" {...line('ilp', -4)} />
      <line className="railmap__track" {...line('ilp', 4)} />
      <line className="railmap__lane" {...line('driver')} />
      {PROTOCOL_EDGES.map((_, i) => LANES.map((lane) => {
        const [cx, cy] = railPt(o, i, lane)
        return <circle key={`${i}${lane}`} className="railmap__tick" cx={cx} cy={cy} r={2.5} />
      }))}
      {PROTOCOL_EDGES.map((e, i) => {
        const [x1, y1] = railPt(o, i, e.from)
        const [x2, y2] = railPt(o, i, e.to)
        const state = step === null || i === step ? '' : 'is-dim'
        return (
          <g key={i} className={`railmap__edge ${e.value ? 'railmap__edge--value' : 'railmap__edge--msg'} ${state}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            <circle className="railmap__stop" cx={x1} cy={y1} r={7} />
            <circle className="railmap__stop" cx={x2} cy={y2} r={7} />
          </g>
        )
      })}
    </svg>
  )
}

/* Phone layout: one row per step, each with its own slice of the four lanes,
   so the lanes run unbroken down the list and text sets its own height. */
const ROW_X: Record<Lane, string> = { app: '10%', passenger: '40%', ilp: '66%', driver: '92%' }
function RailRow({ i }: { i: number }) {
  const e = PROTOCOL_EDGES[i]
  return (
    <svg className="railrow__map" aria-hidden="true" focusable="false">
      <line className="railmap__lane railmap__lane--app" x1={ROW_X.app} y1="0" x2={ROW_X.app} y2="100%" />
      <line className="railmap__lane" x1={ROW_X.passenger} y1="0" x2={ROW_X.passenger} y2="100%" />
      <line className="railmap__track" x1={ROW_X.ilp} y1="0" x2={ROW_X.ilp} y2="100%" transform="translate(-3 0)" />
      <line className="railmap__track" x1={ROW_X.ilp} y1="0" x2={ROW_X.ilp} y2="100%" transform="translate(3 0)" />
      <line className="railmap__lane" x1={ROW_X.driver} y1="0" x2={ROW_X.driver} y2="100%" />
      <g className={`railmap__edge ${e.value ? 'railmap__edge--value' : 'railmap__edge--msg'}`}>
        <line x1={ROW_X[e.from]} y1="50%" x2={ROW_X[e.to]} y2="50%" />
        <circle className="railmap__stop" cx={ROW_X[e.from]} cy="50%" r={6} />
        <circle className="railmap__stop" cx={ROW_X[e.to]} cy="50%" r={6} />
      </g>
    </svg>
  )
}

function Protocol() {
  const t = useT()
  const steps = [
    [t.protocol.st1t, t.protocol.st1], [t.protocol.st2t, t.protocol.st2], [t.protocol.st3t, t.protocol.st3],
    [t.protocol.st4t, t.protocol.st4], [t.protocol.st5t, t.protocol.st5], [t.protocol.st6t, t.protocol.st6],
  ]
  const laneLabels: Record<Lane, string> = { app: t.protocol.app, passenger: t.protocol.passenger, ilp: t.protocol.ilp, driver: t.protocol.driver }
  // Everything is on screen at once. Pointing at a step only highlights it.
  const [hot, setHot] = useState<number | null>(null)
  const hover = (i: number) => ({ onMouseEnter: () => setHot(i), onMouseLeave: () => setHot(null) })
  const pct = (v: number) => `${(v / RAIL.h.h) * 100}%`

  return (
    <section id="protocol" className="protocol on-dark" aria-labelledby="protocol-title">
      <div className="wrap">
        <header className="protocol__head">
          <h2 id="protocol-title" className="display t-d1">{t.protocol.title}</h2>
          <div className="protocol__intro">
            <p className="t-lead">{t.protocol.lead}</p>
            <ul className="protocol__legend">
              <li><svg viewBox="0 0 40 8" aria-hidden="true"><line className="legend-value" x1="2" y1="4" x2="38" y2="4" /></svg>{t.protocol.legendValue}</li>
              <li><svg viewBox="0 0 40 8" aria-hidden="true"><line className="legend-msg" x1="2" y1="4" x2="38" y2="4" /></svg>{t.protocol.legendMsg}</li>
            </ul>
          </div>
        </header>

        {/* wide screens: one map, the six steps written under their stations */}
        <div className="railwrap railwrap--h">
          <div className="railwrap__canvas">
            <RailMap o="h" step={hot} />
            {LANES.map((lane) => (
              <span key={lane} className="railwrap__lane" style={{ top: pct(RAIL.h.lane[lane]) }}>
                {laneLabels[lane]}
                {lane === 'app' && <small>{t.protocol.appLayer}</small>}
              </span>
            ))}
          </div>
          <ol className="railsteps">
            {steps.map(([title, body], i) => (
              <li key={title} className={hot !== null && hot !== i ? 'is-dim' : ''} {...hover(i)}>
                <h3><span className="num">{i + 1}</span>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* phones: the lanes run down the page, one row per step */}
        <div className="railwrap railwrap--v">
          <div className="railrow railrow--head" aria-hidden="true">
            <span />
            <div className="railrow__map railrow__labels">
              {LANES.map((lane) => <span key={lane} className={`railrow__lane railrow__lane--${lane}`} style={{ left: ROW_X[lane] }}>{laneLabels[lane]}</span>)}
            </div>
          </div>
          <ol>
            {steps.map(([title, body], i) => (
              <li key={title} className="railrow">
                <div className="railrow__text">
                  <h3><span className="num">{i + 1}</span>{title}</h3>
                  <p>{body}</p>
                </div>
                <RailRow i={i} />
              </li>
            ))}
          </ol>
          <p className="railrow__key">{t.protocol.app}: {t.protocol.appLayer}</p>
        </div>
      </div>
    </section>
  )
}

/* ── Safety ──────────────────────────────────────────────── */
function Safety() {
  const t = useT()
  const rows = [[t.safety.r1t, t.safety.r1], [t.safety.r2t, t.safety.r2], [t.safety.r3t, t.safety.r3], [t.safety.r4t, t.safety.r4], [t.safety.r5t, t.safety.r5]]
  return (
    <section id="safety" className="safety wrap" aria-labelledby="safety-title">
      <header className="safety__head" data-reveal>
        <h2 id="safety-title" className="display t-d1">{t.safety.title}</h2>
        <p className="t-lead muted">{t.safety.lead}</p>
      </header>
      <dl className="safety__list">
        {rows.map(([k, v], i) => <div key={k} data-reveal style={stagger(i)}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </section>
  )
}

/* ── USSD (planned) ────────────────────────────────────────── */
// Feature phones and no data: the same fare and the same Open Payments flow,
// reached by dialling a code. Planned, so the section says so up front.
function Ussd() {
  const t = useT()
  const u = t.ussd
  const steps: [string, string, string | null, string | null][] = [
    [u.s1t, u.s1, u.s1in, null], [u.s2t, u.s2, u.s2in, null], [u.s3t, u.s3, u.s3in, null],
    [u.s4t, u.s4, u.s4in, null], [u.s5t, u.s5, null, u.s5note],
  ]
  return (
    <section id="ussd" className="ussd" aria-labelledby="ussd-title">
      <div className="wrap ussd__inner">
        <header className="ussd__head" data-reveal>
          <span className="ussd__tag">{u.tag}</span>
          <h2 id="ussd-title" className="display t-d1">{u.title}</h2>
          <p className="t-lead muted">{u.lead}</p>
        </header>
        <ol className="ussd__steps">
          {steps.map(([title, body, input, note], i) => (
            <li key={title} className="ussd__step" data-reveal style={stagger(i)}>
              <p className="ussd__label"><span>{String(i + 1).padStart(2, '0')}</span>{title}</p>
              <div className="ussd__screen" role="img" aria-label={`${title}: ${body.replace(/\n/g, ', ')}${input ? `, ${input}` : ''}`}>
                <div className="ussd__text">{body.split('\n').map((line, k) => <span key={k} className={k === 0 ? 'ussd__first' : undefined}>{line}</span>)}</div>
                {input ? <div className="ussd__input">{input}</div> : <div className="ussd__note">{note}</div>}
              </div>
            </li>
          ))}
        </ol>
        <div className="ussd__foot">
          <Button to="/ussd" variant="secondary" icon="phone" arrow>{t.ussdSim.cta}</Button>
          <p className="t-caption muted">{u.foot}</p>
        </div>
      </div>
    </section>
  )
}

/* ── Closing + footer ────────────────────────────────────── */
function Closing() {
  const t = useT()
  const ref = useRef<HTMLElement>(null)
  useParallax(ref)
  return (
    <section ref={ref} className="closing on-dark" aria-labelledby="closing-title">
      <Photo name="jimma-streetlights" widths={[1200, 2400]} sizes="100vw" alt="Streetlights glowing over a row of shops in Jimma at night" className="closing__photo" />
      <div className="closing__shade" aria-hidden="true" />
      <div className="closing__inner wrap">
        <h2 id="closing-title" className="display t-hero closing__title" data-reveal>{t.closing.titleA}<br /><em>{t.closing.titleB}</em></h2>
        <p className="t-lead closing__lead" data-reveal style={stagger(1)}>{t.closing.lead}</p>
        <div className="hero__ctas" data-reveal style={stagger(2)}>
          <Button variant="light" arrow to="/pay">{t.closing.ctaPay}</Button>
          <Button variant="secondary" to="/driver">{t.closing.ctaDriver}</Button>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  const t = useT()
  return (
    <footer className="footer">
      <div className="wrap footer__grid">
        <div className="footer__brand">
          <Logo size={30} showPlace />
          <p className="t-small muted">{t.footer.team}</p>
        </div>
        <nav className="footer__links" aria-label="Footer">
          <Link to="/pay">{t.nav.pay}</Link>
          <Link to="/driver">{t.nav.driverApp}</Link>
          <Link to="/ussd">{t.ussdSim.cta}</Link>
          <Link to="/design">{t.footer.system}</Link>
          <a href="https://openpayments.dev" rel="noreferrer" target="_blank">Open Payments</a>
          <a href="https://interledger.org" rel="noreferrer" target="_blank">Interledger</a>
        </nav>
        <LangSwitch />
        <div className="footer__legal">
          <p>{t.footer.disclaimer}</p>
          <p>
            {t.footer.photos}{' '}
            <a className="text-link" href="https://commons.wikimedia.org/wiki/File:Street_Lights,_Jimma_(11513225634).jpg" target="_blank" rel="noreferrer">1</a>{' · '}
            <a className="text-link" href="https://creativecommons.org/licenses/by-sa/2.0/" target="_blank" rel="noreferrer">CC BY-SA 2.0</a>
          </p>
          <p>
            {t.footer.photo3}{' '}
            <a className="text-link" href="https://commons.wikimedia.org/wiki/File:Taxi_Addis_Abeba.JPG" target="_blank" rel="noreferrer">2</a>{' · '}
            <a className="text-link" href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>
          </p>
          <p>
            {t.footer.photo4}{' '}
            <a className="text-link" href="https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D8%B9%D9%85%D9%84%D9%87_91.jpg" target="_blank" rel="noreferrer">3</a>{' · '}
            <a className="text-link" href="https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D8%B9%D9%85%D9%84%D9%87_97.jpg" target="_blank" rel="noreferrer">4</a>{' · '}
            <a className="text-link" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>
          </p>
        </div>
      </div>
    </footer>
  )
}

export function Landing() {
  const t = useT()
  const lang = useLang()
  useReveal([lang])
  return (
    <>
      <a href="#main" className="skip-link">{t.nav.skip}</a>
      <Nav />
      <main id="main" className="landing-main">
        <Hero />
        <Statement />
        <HowItWorks />
        <LiveDemo />
        <Drivers />
        <Protocol />
        <Safety />
        <Ussd />
        <Closing />
      </main>
      <Footer />
    </>
  )
}
