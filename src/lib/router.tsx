import { useEffect, useLayoutEffect, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'

/**
 * A tiny hash router: routes live after "#/", so the build works on any static
 * host. A hash that does not start with "/" (e.g. "#how") is an in-page anchor
 * on the landing page and leaves the route alone.
 */

let lastRoute = '/'

function readRoute(): string {
  const h = window.location.hash
  if (h.startsWith('#/')) lastRoute = h.slice(1) || '/'
  else if (h === '' || h === '#') lastRoute = '/'
  return lastRoute
}

/*
 * One hashchange listener for the whole app. When the route (not an in-page
 * anchor) changes, React re-renders inside a View Transition so screens
 * cross-fade instead of cutting. Browsers without the API, and people who
 * prefer reduced motion, get the plain instant swap.
 */
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
type VT = { finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void>; skipTransition: () => void }
type VTDocument = Document & { startViewTransition?: (cb: () => void) => VT }
let active: VT | null = null
const ignore = () => {}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const before = lastRoute
    const after = readRoute()
    const doc = document as VTDocument
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (before === after || !doc.startViewTransition || reduced) return notify()
    // A navigation during a running transition: finish the old one and swap
    // instantly, so fast taps never leave a stale screen on view.
    if (active) { active.skipTransition(); return notify() }
    const vt = doc.startViewTransition(() => flushSync(notify))
    active = vt
    // Aborted or skipped transitions reject; the DOM update still happens.
    vt.ready.catch(ignore)
    vt.updateCallbackDone.catch(ignore)
    vt.finished.catch(ignore).finally(() => { if (active === vt) active = null })
  })
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

export function useRoute() {
  const full = useSyncExternalStore(subscribe, readRoute, () => '/')
  const [path, query = ''] = full.split('?')
  return { path, params: new URLSearchParams(query), full }
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const url = `#${to}`
  if (opts.replace) {
    history.replaceState(null, '', url)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else {
    window.location.hash = to
  }
}

/** Match "/pay/:id" style patterns. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean)
  const s = path.split('/').filter(Boolean)
  if (p.length !== s.length) return null
  const out: Record<string, string> = {}
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) out[p[i].slice(1)] = decodeURIComponent(s[i])
    else if (p[i] !== s[i]) return null
  }
  return out
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

export function Link({ to, onClick, ...rest }: LinkProps) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
  }
  return <a href={`#${to}`} onClick={handle} {...rest} />
}

/** Scroll to the top whenever the route (not an in-page anchor) changes. */
export function useScrollTopOnRoute(path: string) {
  // Layout effect: runs inside the transition's commit, so the new screen is captured at the top.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [path])
}

/** Declarative redirect (navigation is a side effect, so it runs after render). */
export function Redirect({ to }: { to: string }) {
  useEffect(() => {
    navigate(to, { replace: true })
  }, [to])
  return null
}
