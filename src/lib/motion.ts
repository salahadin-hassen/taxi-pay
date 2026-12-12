import { useEffect, useRef, useState, type RefObject } from 'react'

/** True when the person asked the OS for less motion. */
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Scroll reveals. Any element with `data-reveal` fades and rises into place the
 * first time it enters the viewport. `style={{ '--i': n }}` staggers siblings.
 * The hidden state only applies under `html.motion`, so content never stays
 * hidden if JavaScript fails or motion is reduced.
 */
export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    // A separate attribute, not a class: React rewrites className on re-render
    // and would silently hide an element that had already been revealed.
    const els = [...document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-in])')]
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.setAttribute('data-in', ''))
      return
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.setAttribute('data-in', ''); io.unobserve(e.target) }
      }),
      { rootMargin: '0px 0px -10% 0px', threshold: 0.12 },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

/**
 * Writes the element's scroll progress through the viewport to `--p`
 * (-1 entering from below … 0 centred … 1 leaving at the top). CSS turns it
 * into a transform, so the work stays on the compositor.
 */
export function useParallax<T extends HTMLElement>(ref: RefObject<T | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el || prefersReducedMotion()) return
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      if (r.bottom < -vh || r.top > vh * 2) return
      const p = ((vh / 2) - (r.top + r.height / 2)) / ((vh + r.height) / 2)
      el.style.setProperty('--p', Math.max(-1, Math.min(1, p)).toFixed(4))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  }, [ref])
}

/** Is the element on screen? Used to start and pause autoplaying demos. */
export function useInView<T extends HTMLElement>(ref: RefObject<T | null>, rootMargin = '0px', once = false) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => {
      if (once && e.isIntersecting) { setInView(true); io.disconnect(); return }
      if (!once) setInView(e.isIntersecting)
    }, { rootMargin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, rootMargin, once])
  return inView
}

/** Counts a number up to `target` with an ease-out curve whenever `run` turns true. */
export function useCountUp(target: number, run: boolean, ms = 900) {
  const [value, setValue] = useState(run ? target : 0)
  const from = useRef(0)
  useEffect(() => {
    if (!run || prefersReducedMotion()) return
    const start = performance.now()
    const a = from.current
    let raf = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(Math.round(a + (target - a) * eased))
      if (t < 1) raf = requestAnimationFrame(tick)
      else from.current = target
    })
    return () => cancelAnimationFrame(raf)
  }, [target, run, ms])
  // Reduced motion: no counting, just the number.
  return prefersReducedMotion() ? (run ? target : 0) : value
}
