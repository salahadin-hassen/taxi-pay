import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useOnline } from '../lib/online'
import { LANGS, setLang, useLang, useT, type Lang } from '../i18n'
import { DICTS } from '../i18n'
import { Icon } from './Icon'
import { Link } from '../lib/router'
import { Logo } from './Brand'

/* ── Language switch ─────────────────────────────────────── */
export function LangSwitch({ tone = 'ink' }: { tone?: 'ink' | 'light' }) {
  const lang = useLang()
  const t = useT()
  return (
    <div className={`lang lang--${tone}`} role="group" aria-label={t.common.language}>
      {LANGS.map((l: Lang) => (
        <button key={l} type="button" className="lang__opt" aria-pressed={l === lang} lang={l} onClick={() => setLang(l)} title={DICTS[l].lang[l]}>
          {DICTS[l].meta.short}
        </button>
      ))}
    </div>
  )
}

/** Compact language control for app bars: one button, choices in a sheet. */
export function LangMenu({ tone = 'ink' }: { tone?: 'ink' | 'light' }) {
  const lang = useLang()
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={`lang-btn lang-btn--${tone}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${t.common.language}: ${DICTS[lang].lang[lang]}`}>
        <Icon name="globe" size={17} />
        <span lang={lang}>{DICTS[lang].meta.short}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t.common.language}>
        <ul className="lang-list">
          {LANGS.map((l) => (
            <li key={l}>
              <button type="button" className="lang-list__opt" aria-pressed={l === lang} lang={l} onClick={() => { setLang(l); setOpen(false) }}>
                <span>{DICTS[l].lang[l]}</span>
                {l === lang && <Icon name="check" size={18} strokeWidth={2.2} />}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  )
}

/* ── App bar for the passenger and driver apps ───────────── */
export function AppBar({ title, back, right, tone = 'ink' }: { title?: string; back?: string | (() => void); right?: ReactNode; tone?: 'ink' | 'light' }) {
  const t = useT()
  return (
    <header className={`appbar appbar--${tone}`}>
      <div className="appbar__side">
        {back ? (
          typeof back === 'string' ? (
            <Link to={back} className="icon-btn" aria-label={t.common.back}><Icon name="arrowLeft" /></Link>
          ) : (
            <button type="button" className="icon-btn" aria-label={t.common.back} onClick={back}><Icon name="arrowLeft" /></button>
          )
        ) : (
          <Link to="/" className="appbar__home" aria-label="TaxiPay home"><Logo size={26} tone={tone === 'light' ? 'light' : 'ink'} /></Link>
        )}
      </div>
      {title && <h1 className="appbar__title">{title}</h1>}
      <div className="appbar__side appbar__side--end">{right ?? <LangMenu tone={tone} />}</div>
    </header>
  )
}

/** The app column: a phone-width surface, centred on larger screens. */
export function AppScreen({ children, tone = 'ivory', className }: { children: ReactNode; tone?: 'ivory' | 'paper' | 'night'; className?: string }) {
  return (
    <div className={`app app--${tone}`}>
      <main id="main" className={`app__col ${className ?? ''}`}>{children}</main>
    </div>
  )
}

/** Sticky bottom action area: primary action always under the thumb. */
export function ActionBar({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="actionbar">
      {note && <div className="actionbar__note">{note}</div>}
      <div className="actionbar__row">{children}</div>
    </div>
  )
}

/* ── Toasts ──────────────────────────────────────────────── */
type Toast = { id: number; text: string; tone: 'success' | 'info' }
let toasts: Toast[] = []
const toastListeners = new Set<() => void>()
let toastId = 0

export function toast(text: string, tone: Toast['tone'] = 'info') {
  const id = ++toastId
  toasts = [...toasts, { id, text, tone }]
  toastListeners.forEach((l) => l())
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== id)
    toastListeners.forEach((l) => l())
  }, 4200)
}

export function Toaster() {
  const list = useSyncExternalStore((l) => (toastListeners.add(l), () => toastListeners.delete(l)), () => toasts, () => toasts)
  return (
    <div className="toaster" role="status" aria-live="polite">
      {list.map((x) => (
        <div key={x.id} className={`toast toast--${x.tone}`}>
          <Icon name={x.tone === 'success' ? 'check' : 'info'} size={18} strokeWidth={2.2} />
          {x.text}
        </div>
      ))}
    </div>
  )
}

/* ── Sheet: native <dialog> (focus trap, Esc, inert background for free) ── */
export function Sheet({ open, onClose, title, children, variant = 'bottom' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; variant?: 'bottom' | 'full' }) {
  const ref = useRef<HTMLDialogElement>(null)
  const t = useT()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    // Backdrop click is a pointer convenience; Esc and the close button cover keyboard users.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog ref={ref} className={`sheet sheet--${variant}`} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet__body">
        <div className="sheet__head">
          <h2 className="t-title">{title}</h2>
          <button type="button" className="icon-btn" aria-label={t.common.close} onClick={onClose}><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** Shown only while the device is offline: says plainly what that means for this screen. */
export function OfflineNote({ text }: { text: string }) {
  const online = useOnline()
  if (online) return null
  return <p className="note note--offline" role="status"><Icon name="alert" size={16} />{text}</p>
}
