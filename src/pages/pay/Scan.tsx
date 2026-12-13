import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useT } from '../../i18n'
import { EXAMPLE_DRIVERS } from '../../lib/domain'
import { Link, navigate } from '../../lib/router'
import { parseScanned } from '../../lib/qr'
import { findDriver, getState } from '../../lib/store'
import { lookupDriver } from '../../lib/directory'
import { AppBar, AppScreen } from '../../components/chrome'
import { Icon } from '../../components/Icon'
import { Button, ExampleTag, Plate } from '../../components/ui'

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }
type DetectorCtor = new (opts: { formats: string[] }) => Detector
const BarcodeDetectorCtor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
const canScan = typeof window !== 'undefined' && !!BarcodeDetectorCtor && !!navigator.mediaDevices?.getUserMedia

export function ScanPage() {
  const t = useT()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [camera, setCamera] = useState<'off' | 'on' | 'denied'>('off')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  const go = (value: string) => {
    const parsed = parseScanned(value)
    if (!parsed) { setError(t.scan.notFound); return false }
    const open = (id: string) => { stop(); navigate(`/pay/${id}${parsed.fareMinor ? `?amount=${parsed.fareMinor}` : ''}`) }
    const driver = findDriver(getState(), parsed.driverQuery)
    if (driver) { open(driver.id); return true }
    // Not on this phone: a taxi registered on another phone, from the shared directory.
    lookupDriver(parsed.driverQuery).then((d) => { if (d) open(d.id); else { stop(); setError(t.scan.notFound) } })
    return true
  }

  const stop = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop())
    streamRef.current = null
    setCamera((c) => (c === 'on' ? 'off' : c))
  }

  const start = async () => {
    setError(null)
    try {
      // Full HD with continuous focus: a dense or creased code needs the pixels.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] },
        audio: false,
      }).catch(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }))
      streamRef.current = stream
      setCamera('on')
      const v = videoRef.current!
      v.srcObject = stream
      await v.play()
    } catch {
      setCamera('denied')
    }
  }

  // Detection loop while the camera runs.
  useEffect(() => {
    if (camera !== 'on' || !BarcodeDetectorCtor) return
    const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] })
    let alive = true
    const tick = async () => {
      if (!alive || !videoRef.current) return
      try {
        const found = await detector.detect(videoRef.current)
        if (found[0] && go(found[0].rawValue)) return
      } catch {
        /* frame not ready */
      }
      setTimeout(tick, 120)
    }
    tick()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera])

  useEffect(() => () => streamRef.current?.getTracks().forEach((tr) => tr.stop()), [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    go(code)
  }

  return (
    <AppScreen tone="night">
      <AppBar tone="light" back="/" title={t.scan.title} />
      <div className="scan on-dark">
        <div className={`viewfinder${camera === 'on' ? ' is-live' : ''}`}>
          <video ref={videoRef} playsInline muted aria-hidden="true" />
          <span className="viewfinder__c viewfinder__c--tl" /><span className="viewfinder__c viewfinder__c--tr" />
          <span className="viewfinder__c viewfinder__c--bl" /><span className="viewfinder__c viewfinder__c--br" />
          {camera !== 'on' && (
            <div className="viewfinder__idle">
              <Icon name="qr" size={44} strokeWidth={1.3} />
              {canScan && camera !== 'denied' && (
                <Button variant="light" size="m" icon="camera" onClick={start}>{t.scan.start}</Button>
              )}
            </div>
          )}
          {camera === 'on' && <span className="viewfinder__sweep" aria-hidden="true" />}
        </div>
        <p className="scan__hint" role="status">
          {camera === 'denied' ? t.scan.denied : canScan ? t.scan.hint : t.scan.unsupported}
        </p>
        {camera === 'on' && <Button variant="ghost" size="m" onClick={stop}>{t.scan.stop}</Button>}

        <form className="scan__form" onSubmit={submit} noValidate>
          <label htmlFor="taxi-code" className="scan__label">{t.scan.codeLabel}</label>
          <div className="scan__row">
            <input
              id="taxi-code"
              className="scan__input"
              value={code}
              onChange={(e) => { setCode(e.target.value); setError(null) }}
              placeholder={t.scan.codePlaceholder}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'scan-err' : undefined}
            />
            <Button variant="light" size="m" type="submit" disabled={!code.trim()}>{t.scan.find}</Button>
          </div>
          {error && <p id="scan-err" className="scan__error" role="alert"><Icon name="alert" size={15} />{error}</p>}
        </form>

        <div className="scan__examples">
          <p className="scan__label">{t.scan.examples}</p>
          <ul>
            {EXAMPLE_DRIVERS.map((d) => (
              <li key={d.id}>
                <button type="button" className="example-taxi" onClick={() => go(d.code)}>
                  <Icon name={d.vehicle} size={20} />
                  <span className="example-taxi__text">
                    <span>{d.code} <ExampleTag /></span>
                    <span className="example-taxi__name">{d.name}</span>
                  </span>
                  <Plate plate={d.plate} size="s" />
                  <Icon name="chevronRight" size={18} />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <Link to="/ussd" className="example-taxi scan__ussd">
          <Icon name="phone" size={20} />
          <span className="example-taxi__text">
            <span>{t.scan.ussdTitle}</span>
            <span className="example-taxi__name">{t.scan.ussdSub}</span>
          </span>
          <Icon name="chevronRight" size={18} />
        </Link>
      </div>
    </AppScreen>
  )
}
