import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/noto-sans-ethiopic/ethiopic-400.css'
import '@fontsource/noto-sans-ethiopic/ethiopic-500.css'
import '@fontsource/noto-sans-ethiopic/ethiopic-600.css'
import '@fontsource/noto-serif-ethiopic/ethiopic-400.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/app.css'
import './styles/landing.css'
import './styles/system.css'
import App from './App'

// Opt in to scroll reveals only when JS runs and the person hasn't asked for less motion.
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('motion')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline shell for the installed app (production web only; the native app ships its files inside).
const native = 'Capacitor' in window
// The Android app opens straight to paying, like the installed web app does.
if (native && (location.hash === '' || location.hash === '#/')) location.hash = '#/pay'
if (import.meta.env.PROD && !native && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}
