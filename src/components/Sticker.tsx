import type { Driver } from '../lib/domain'
import { Mark } from './Brand'
import { QRCode } from './QRCode'

/**
 * The physical window sticker (100 × 150 mm). It is always trilingual,
 * whatever language the app is set to, because every passenger reads it.
 * Sized in container-query units so the same component renders as a
 * thumbnail on the landing page and at print size.
 */
const LINES = {
  scan: ['Scan to pay your fare', 'Kaffaltii geejjibaa kaffaluuf skaan godhaa', 'ታሪፍዎን ለመክፈል ይቃኙ'],
  check: 'Check the name and plate on your phone before you pay.',
  cash: ['Cash also accepted', 'Maallaqni callaa ni fudhatama', 'በጥሬ ገንዘብም ይቻላል'],
}

export function Sticker({ driver, link, className }: { driver: Driver; link: string; className?: string }) {
  return (
    <div className={`sticker ${className ?? ''}`}>
      <div className="sticker__inner">
        <header className="sticker__head">
          <span className="sticker__brand"><Mark size={28} /> TaxiPay</span>
          <span className="sticker__place">Jimma</span>
        </header>
        <div className="sticker__livery" aria-hidden="true" />
        <p className="sticker__scan">{LINES.scan[0]}</p>
        <p className="sticker__scan-alt" lang="om">{LINES.scan[1]}</p>
        <p className="sticker__scan-alt" lang="am">{LINES.scan[2]}</p>
        <div className="sticker__qr">
          <QRCode value={link} label={`Pay ${driver.name}`} size={400} fg="#000000" />
        </div>
        <div className="sticker__id">
          <span className="sticker__code">{driver.code}</span>
          <span className="sticker__plate">{driver.plate}</span>
        </div>
        <p className="sticker__check">{LINES.check}</p>
        <footer className="sticker__foot">
          <span>{LINES.cash[0]}</span>
          <span lang="om">{LINES.cash[1]}</span>
          <span lang="am">{LINES.cash[2]}</span>
        </footer>
      </div>
    </div>
  )
}
