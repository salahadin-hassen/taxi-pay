import { useSyncExternalStore } from 'react'

/** Live navigator.onLine. Used to say plainly what happens when signal drops mid-ride. */
const subscribe = (l: () => void) => {
  window.addEventListener('online', l)
  window.addEventListener('offline', l)
  return () => { window.removeEventListener('online', l); window.removeEventListener('offline', l) }
}
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true)
