import { useEffect } from 'react'
import { match, useRoute, useScrollTopOnRoute } from './lib/router'
import { Toaster } from './components/chrome'
import { syncRegistered } from './lib/directory'
import { Landing } from './pages/landing/Landing'
import { ScanPage } from './pages/pay/Scan'
import { VerifyPage } from './pages/pay/Verify'
import { ReviewPage } from './pages/pay/Review'
import { ConsentPage } from './pages/pay/Consent'
import { ProcessingPage } from './pages/pay/Processing'
import { LivePage } from './pages/pay/Live'
import { ResultPage } from './pages/pay/Result'
import { DriverHome } from './pages/driver/Home'
import { RegisterPage } from './pages/driver/Register'
import { QrPage } from './pages/driver/Qr'
import { StickerPage } from './pages/driver/StickerPage'
import { UssdPage } from './pages/ussd/Ussd'
import { DesignSystem } from './pages/system/DesignSystem'
import { NotFound } from './pages/NotFound'

function Routes() {
  const { path, params } = useRoute()
  let m: Record<string, string> | null
  if (path === '/') return <Landing />
  if (path === '/pay') return <ScanPage />
  if ((m = match('/pay/live/:sid', path))) return <LivePage sid={m.sid} />
  if ((m = match('/pay/result/:tx', path))) return <ResultPage txId={m.tx} />
  if ((m = match('/pay/:id/review', path))) return <ReviewPage driverId={m.id} />
  if ((m = match('/pay/:id/consent', path))) return <ConsentPage driverId={m.id} />
  if ((m = match('/pay/:id/processing', path))) return <ProcessingPage driverId={m.id} />
  if ((m = match('/pay/:id', path))) {
    const amount = Number(params.get('amount'))
    return <VerifyPage key={m.id} driverId={m.id} presetMinor={Number.isInteger(amount) && amount > 0 ? amount : undefined} />
  }
  if (path === '/driver') return <DriverHome />
  if (path === '/driver/register') return <RegisterPage />
  if (path === '/driver/qr') return <QrPage />
  if (path === '/driver/sticker') return <StickerPage />
  if (path === '/ussd') return <UssdPage />
  if (path === '/design') return <DesignSystem />
  return <NotFound />
}

const TITLES: [RegExp, string][] = [
  [/^\/pay/, 'Pay a fare · TaxiPay'],
  [/^\/driver/, 'Driver · TaxiPay'],
  [/^\/ussd/, 'USSD preview · TaxiPay'],
  [/^\/design/, 'Design system · TaxiPay'],
]

export default function App() {
  const { path } = useRoute()
  useScrollTopOnRoute(path)
  // Taxis registered on this phone go into the shared directory, so their stickers work on every phone.
  useEffect(() => { void syncRegistered() }, [])
  useEffect(() => {
    document.title = TITLES.find(([re]) => re.test(path))?.[1] ?? 'TaxiPay Jimma: pay the fare, not in change'
  }, [path])
  return (
    <div className="root">
      <Routes />
      <Toaster />
    </div>
  )
}
