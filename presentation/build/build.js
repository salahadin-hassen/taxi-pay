// Builds ../TaxiPay-Jimma-Final.pptx (10 slides, 16:9).
// Run from this folder:  npm install && node build.js
// Fonts: Inter (Black, SemiBold, Regular). Present from the PDF, or from a
// machine with Inter installed, so the headlines keep their weight.
//
// The slide order follows the hackathon's live-pitch criteria:
//   working prototype + UX · edge cases, fraud and failure · local ecosystem
//   and adapters · accessibility, low bandwidth and USSD · pitch clarity · Q&A
const pptxgen = require('pptxgenjs')
const path = require('path')

const A = path.join(__dirname, 'assets') + '/'
const OUT = process.argv[2] || path.join(__dirname, '..', 'TaxiPay-Jimma-Final.pptx')
let applyTheme = null
try { ({ applyTheme } = require('/home/sahelyon/.claude/skills/synced/c9e80499-f0d5-460a-b209-67bff9db0757_6067abd5-fa41-4964-96eb-48456d6aa807/pptx/scripts/apply_theme.js')) } catch { /* theme colours stay Office defaults for scheme colours; slides use hex */ }

const HEAD = 'Inter Black', BODY = 'Inter', SEMI = 'Inter SemiBold'
const THEME = {
  name: 'TaxiPay Night', headFontFace: HEAD, bodyFontFace: BODY,
  colors: {
    dk1: '000000', lt1: 'FFFFFF', dk2: '1C1A5C', lt2: 'E9EEF0',
    accent1: 'D4F988', accent2: '618F6E', accent3: '2A2B60', accent4: '425563', accent5: 'B9C3CC', accent6: '3D4E64',
    hlink: 'D4F988', folHlink: 'B9C3CC',
  },
}
const LIME = 'D4F988', WHITE = 'FFFFFF', SOFT = 'DCE3EA', DIM = 'A9B1BB', BLACK = '000000'
const W = 13.333, M = 0.75

// Speaker notes, with timings for a 9-minute run (one minute of slack).
const NOTES = [
  '[0:00–0:35] Every day in Jimma, a 15-birr ride depends on someone having the right notes. TaxiPay lets a passenger scan a code in the minibus or bajaj and pay from their own wallet to the driver’s, even when they use different providers. It runs on Open Payments and Interledger, and today it runs live on the Interledger test network.',
  '[0:35–1:20] We have not run formal interviews yet, so this slide states the problem, not survey results. Describe what anyone riding a Jimma minibus or bajaj sees: riders searching for small notes, drivers counting change at the roadside, phone screenshots offered as proof of payment. Close with the point that riders already hold mobile wallets that cannot reach the driver’s. Be upfront: structured rider and driver interviews come before the pilot.',
  '[1:20–2:05] Three steps. Scan the sticker: the code only identifies the driver’s wallet. Check: the driver’s name and plate appear on your phone, so a QR swapped onto another taxi is caught before you pay. Approve: you consent inside your own wallet, for this fare only. The driver’s phone confirms when it lands.',
  '[2:05–3:05] TaxiPay is only the app layer: it never holds funds or credentials. These are real Open Payments calls on the Interledger test network: resolve both wallet addresses, create an incoming payment on the driver’s wallet, get a quote from the rider’s wallet, the rider grants consent for exactly that amount, the outgoing payment is created and Interledger settles between providers. For Jimma: a local wallet that does not speak Open Payments yet runs Rafiki, the open-source Open Payments and Interledger node, in front of its own ledger. Riders keep the wallet they already have, and balances stay in birr.',
  '[3:05–4:35] LIVE DEMO, about 90 seconds. Scan the printed sticker or pick taxi TX-0142: name, plate and standard fare are already there. Choose Live test network, approve in the test wallet, and come back to the receipt. It only says paid once the driver’s wallet has received the money. Point at the quote: the rider’s wallet shows its fee before approval. Show the driver phone receiving it. Backup if Wi-Fi fails: the simulated mode, which is clearly labelled.',
  '[4:35–5:35] Fraud is stopped before money moves. A swapped sticker shows the wrong name and plate. The fare comes from the driver’s registration, and the rider’s wallet grant is capped at the quote, so nobody can be charged more. Failures never charge twice: one payment per session, and status is checked before any retry. If the rider declines or waits too long, nothing is charged and the incoming payment expires. If the signal or the driver’s phone drops, the money still lands and both sides see it on reconnect.',
  '[5:35–6:35] Accessibility and low bandwidth. The app is in English, Afaan Oromoo and Amharic. A first visit downloads about 210 KB, and after that the installed app opens with no signal. For phones with no data at all, the next step is USSD: dial the code, enter the taxi code, check the driver, approve with your wallet PIN, and both phones get an SMS receipt. Be clear USSD is planned, not in today’s prototype. It reuses the same Open Payments flow; it needs a USSD gateway from a mobile operator.',
  '[6:35–7:30] On a 15-birr fare, a per-ride fee is a big share, so the driver always receives the full fare. Any fee belongs to the rider’s wallet and is shown in the quote before they approve; that is how Open Payments quotes work, and the live demo shows it. TaxiPay takes nothing per ride in the pilot. At scale we propose a small flat monthly plan for drivers, cheaper than the fares they lose today, and a micro-fare tier from wallet providers.',
  '[7:30–8:30] Onboarding runs through the drivers’ association at the station. Register in two minutes; an agent verifies ID and licence while the app checks that the wallet belongs to that driver. Each driver gets a tamper-evident sticker, a ten-minute walkthrough and a first test payment. We pilot on two routes with weekly feedback, and cash stays accepted.',
  '[8:30–9:00] Close: Pay the fare, not in change. Thank the judges and invite questions. Keep the live app open on a phone in case they want to see a payment again.',
]

;(async () => {
  const pres = new pptxgen()
  pres.layout = 'LAYOUT_WIDE'
  pres.title = 'TaxiPay Jimma'
  pres.author = 'Group 6, Jimma University'
  pres.theme = { headFontFace: HEAD, bodyFontFace: BODY }
  const C = pres.SchemeColor

  // ---- layouts ----------------------------------------------------------
  const logo = [
    { image: { x: M, y: 0.58, w: 0.34, h: 0.34, path: A + 'mark.png' } },
    { text: { text: 'TaxiPay', options: { x: M + 0.44, y: 0.55, w: 2.5, h: 0.4, fontFace: SEMI, fontSize: 17, color: C.background1, margin: 0, valign: 'middle', charSpacing: -0.3 } } },
  ]
  // Layouts take one run per text object, so label and value are two boxes.
  const date = (x) => [
    { text: { text: 'Date :', options: { x, y: 0.55, w: 0.62, h: 0.4, fontFace: SEMI, fontSize: 13, color: LIME, margin: 0, valign: 'middle' } } },
    { text: { text: '13 December, 2026', options: { x: x + 0.66, y: 0.55, w: 1.75, h: 0.4, fontFace: BODY, fontSize: 13, color: C.background1, margin: 0, valign: 'middle' } } },
  ]
  const head = (o) => ({ placeholder: { options: { name: 'title', type: 'title', fontFace: HEAD, fontSize: 64, color: C.background1, align: 'left', margin: 0, charSpacing: -2.5, lineSpacingMultiple: 0.88, ...o }, text: '' } })

  pres.defineSlideMaster({ title: 'Title', objects: [{ image: { x: 0, y: 0, w: W, h: 7.5, path: A + 'bg-title.jpg' } }, ...logo, ...date(5.6)] })
  pres.defineSlideMaster({ title: 'Closing', objects: [{ image: { x: 0, y: 0, w: W, h: 7.5, path: A + 'bg-title.jpg' } }, ...logo] })
  for (const [n, bg] of [['Content', 'bg-a.jpg'], ['Content Alt', 'bg-b.jpg'], ['Content Wide', 'bg-c.jpg']]) {
    pres.defineSlideMaster({ title: n, objects: [{ image: { x: 0, y: 0, w: W, h: 7.5, path: A + bg } }, ...logo, head({ x: M, y: 1.45, w: 9.5, h: 2.0, valign: 'top' })] })
  }
  const SPLIT = 6.99 // the reference split sits at 52% of the width
  pres.defineSlideMaster({
    title: 'Split',
    objects: [
      { rect: { x: 0, y: 0, w: W, h: 7.5, fill: { color: BLACK } } },
      { image: { x: 0, y: 0, w: SPLIT, h: 7.5, path: A + 'bg-panel.jpg' } },
      ...logo,
      head({ x: M, y: 3.5, w: SPLIT - M - 0.45, h: 3.25, valign: 'bottom', fontSize: 66 }),
    ],
  })

  // ---- helpers ----------------------------------------------------------
  const T = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, fontFace: BODY, color: WHITE, valign: 'top', ...o })
  const glass = (s, name, x, y, w, h, extra = {}) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { objectName: name, x, y, w, h, rectRadius: 0.16, fill: { color: WHITE, transparency: 89 }, line: { color: WHITE, transparency: 45, width: 0.75 }, ...extra })
  // mark: an image in assets (g-live, g-planned, mark) shown at the left of the pill
  const pill = (s, name, x, y, w, runs, mark) => {
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { objectName: name, x, y, w, h: 0.56, rectRadius: 0.28, fill: { color: WHITE, transparency: 88 }, line: { color: WHITE, transparency: 40, width: 0.75 } })
    if (mark) s.addImage({ objectName: name + ' mark', path: A + `${mark}.png`, x: x + 0.24, y: y + 0.165, w: 0.23, h: 0.23, altText: '' })
    T(s, runs, { objectName: name + ' text', x: x + (mark ? 0.58 : 0), y, w: w - (mark ? 0.7 : 0), h: 0.56, fontSize: 16, align: mark ? 'left' : 'center', valign: 'middle' })
  }
  // phone PNG: 711×1324 px, device body at x 72..640, y 72..1253
  const phone = (s, name, file, x, y, w, rotate = 0) => {
    const k = w / 568
    s.addImage({ objectName: name, path: A + `phone-${file}.png`, x: x - 72 * k, y: y - 72 * k, w: 711 * k, h: 1324 * k, rotate, altText: name })
  }
  const card = (s, n, x, y, w, h, title, body, sz = {}) => {
    glass(s, `Card ${n}`, x, y, w, h)
    T(s, title, { objectName: `Card ${n} title`, x: x + 0.3, y: y + (sz.pad ?? 0.3), w: w - 0.6, h: 0.42, fontFace: SEMI, fontSize: sz.t || 21, charSpacing: -0.3 })
    T(s, body, { objectName: `Card ${n} text`, x: x + 0.3, y: y + (sz.bodyY ?? 0.88), w: w - 0.6, h: h - (sz.bodyY ?? 0.88) - 0.2, fontSize: sz.b || 15, color: SOFT, lineSpacingMultiple: 1.2 })
  }
  const slide = (layout, section) => pres.addSlide({ masterName: layout, sectionTitle: section })

  // 1 ── Title ──────────────────────────────────────────────────────────
  pres.addSection({ title: 'Opening' })
  let s = slide('Title', 'Opening')
  T(s, 'TaxiPay', { objectName: 'Product name', x: M - 0.08, y: 1.5, w: 8.2, h: 2.1, fontFace: HEAD, fontSize: 140, charSpacing: -6, valign: 'middle' })
  T(s, 'Jimma', { objectName: 'City', x: M, y: 3.55, w: 6, h: 1.1, fontFace: BODY, fontSize: 76, color: LIME, charSpacing: -2, valign: 'middle' })
  T(s, 'Taxi and bajaj fares, paid wallet to wallet.', { objectName: 'Lead', x: M, y: 4.85, w: 6.4, h: 0.5, fontSize: 20, color: SOFT })
  pill(s, 'Team pill', M, 6.25, 5.3, [{ text: 'Presented by:  ', options: { color: SOFT } }, { text: 'Group 6, Jimma University', options: { color: WHITE } }], 'mark')
  // hackathon hosts, on white so each logo keeps its own colours
  const lh = 0.48, lw = lh * 895 / 140, lx = W - M - lw - 0.3
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { objectName: 'Hosts card', x: lx - 0.3, y: 0.37, w: lw + 0.6, h: lh + 0.3, rectRadius: 0.12, fill: { color: WHITE }, line: { color: WHITE, width: 0.75 } })
  s.addImage({ objectName: 'Hosts: Jimma University, Career club, Interledger Foundation', path: A + 'hosts.png', x: lx, y: 0.52, w: lw, h: lh, altText: 'Jimma University, Jimma University Career club and Interledger Foundation logos' })
  phone(s, 'Driver phone: today’s fares', 'driver', 10.9, 1.35, 2.5, 8)
  phone(s, 'Rider phone: check the taxi', 'verify', 8.75, 2.05, 2.5, -6)
  s.addNotes(NOTES[0])

  // 2 ── Problem ────────────────────────────────────────────────────────
  pres.addSection({ title: 'Problem' })
  s = slide('Split', 'Problem')
  s.addText('Exact change decides the ride', { placeholder: 'title' })
  ;[
    ['Riders hunt for small notes', 'before every short ride, and often can’t find them.'],
    ['Change slows every stop', 'drivers count notes at the roadside, losing time and fares.'],
    ['Screenshots pass as payment', 'an SMS or app screen is easy to fake and hard to check.'],
    ['The money is already digital', 'riders hold mobile wallets that can’t reach the driver’s.'],
  ].forEach(([h, b], i) => {
    const y = 1.0 + i * 1.33
    T(s, `0${i + 1}`, { objectName: `Point ${i + 1} number`, x: 7.75, y: y + 0.02, w: 0.7, h: 0.45, fontFace: HEAD, fontSize: 20 })
    T(s, [{ text: h, options: { fontFace: SEMI, color: WHITE, breakLine: true } }, { text: b, options: { color: DIM, fontSize: 16 } }], { objectName: `Point ${i + 1}`, x: 8.55, y, w: 4.1, h: 1.1, fontSize: 19, lineSpacingMultiple: 1.15 })
  })
  T(s, [{ text: 'Next:  ', options: { color: LIME, fontFace: SEMI } }, { text: 'rider and driver interviews before the pilot', options: { color: DIM } }], { objectName: 'Next step', x: 7.75, y: 6.4, w: 4.9, h: 0.5, fontSize: 13 })
  s.addNotes(NOTES[1])

  // 3 ── Solution ───────────────────────────────────────────────────────
  pres.addSection({ title: 'Solution' })
  s = slide('Content', 'Solution')
  s.addText('Scan. Check.\nApprove.', { placeholder: 'title' })
  const cw3 = (W - 2 * M - 2 * 0.4) / 3
  ;[
    ['Scan the sticker', 'The QR code on the window holds the driver’s wallet address. Nothing is charged yet.'],
    ['Check name and plate', 'The driver’s name, plate and route fare appear before any money moves. A swapped QR shows the wrong taxi.'],
    ['Approve in your wallet', 'You consent in your own wallet, for this one fare. The driver’s phone confirms when it lands.'],
  ].forEach(([h, b], i) => card(s, i + 1, M + i * (cw3 + 0.4), 4.3, cw3, 2.45, h, b))
  s.addNotes(NOTES[2])

  // 4 ── Architecture + local ecosystem ────────────────────────────────
  s = slide('Content Alt', 'Solution')
  s.addText('TaxiPay never\ntouches the money', { placeholder: 'title' })
  pill(s, 'Testnet pill', W - M - 4.1, 0.47, 4.1, [{ text: 'Live on the Interledger test network', options: { fontSize: 14 } }], 'g-live')
  const nw = 3.15, gap = (W - 2 * M - 3 * nw) / 2, ny = 3.75
  ;[['Rider’s wallet', 'any local provider'], ['Interledger', 'settles between providers'], ['Driver’s wallet', 'any local provider']].forEach(([h, sub], i) => {
    const x = M + i * (nw + gap)
    glass(s, `Node ${i + 1}`, x, ny, nw, 1.2)
    T(s, [{ text: h, options: { fontFace: SEMI, fontSize: 21, color: i === 1 ? LIME : WHITE, breakLine: true } }, { text: sub, options: { fontSize: 14, color: SOFT } }], { objectName: `Node ${i + 1} text`, x: x + 0.3, y: ny + 0.25, w: nw - 0.6, h: 0.8, lineSpacingMultiple: 1.15 })
    if (i < 2) s.addShape(pres.shapes.LINE, { objectName: `Flow ${i + 1}`, x: x + nw + 0.18, y: ny + 0.6, w: gap - 0.36, h: 0, line: { color: WHITE, width: 1.25, endArrowType: 'triangle' } })
    if (i !== 1) {
      // the adapter a local provider runs in front of its own ledger
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { objectName: `Adapter ${i + 1}`, x, y: ny + 1.38, w: nw, h: 0.72, rectRadius: 0.12, fill: { color: WHITE, transparency: 96 }, line: { color: LIME, width: 1, dashType: 'dash' } })
      T(s, [{ text: 'Open Payments adapter', options: { fontFace: SEMI, color: LIME, breakLine: true } }, { text: 'Rafiki, run by the provider', options: { color: SOFT, fontSize: 13 } }], { objectName: `Adapter ${i + 1} text`, x: x + 0.3, y: ny + 1.47, w: nw - 0.6, h: 0.58, fontSize: 14, lineSpacingMultiple: 1.1 })
    }
  })
  T(s, [{ text: 'TaxiPay only sends messages: ', options: { fontFace: SEMI, color: WHITE } }, { text: 'the QR code, the fare and the receipt. Local wallets join through Rafiki, the open-source Open Payments node, so riders keep the wallet they have and balances stay in birr.', options: { color: SOFT } }], { objectName: 'Explainer', x: M, y: 6.15, w: W - 2 * M, h: 0.8, fontSize: 15, lineSpacingMultiple: 1.25 })
  s.addNotes(NOTES[3])

  // 5 ── Prototype ──────────────────────────────────────────────────────
  pres.addSection({ title: 'Prototype' })
  s = slide('Split', 'Prototype')
  s.addText('Built and running', { placeholder: 'title' })
  T(s, [{ text: 'taxipay-jimma.pages.dev', options: { color: LIME, fontFace: SEMI, breakLine: true } }, { text: 'Android app and installable web app, live on the Interledger test network.', options: { color: SOFT } }], { objectName: 'Facts', x: M, y: 1.45, w: 5.3, h: 1.3, fontSize: 17, lineSpacingMultiple: 1.25 })
  ;[['verify', 'Rider checks the taxi'], ['review-live', 'Pays on testnet'], ['driver', 'Driver sees it arrive']].forEach(([f, cap], i) => {
    const pw = 1.8, x = 7.24 + i * 2.02, py = 1.45
    phone(s, `Screen: ${cap}`, f, x, py, pw)
    T(s, cap, { objectName: `Caption ${i + 1}`, x: x - 0.1, y: py + pw * 1181 / 568 + 0.28, w: pw + 0.2, h: 0.6, fontSize: 13, color: DIM, align: 'center' })
  })
  ;[['0', 'amounts typed by the driver'], ['4', 'taps, seat to receipt'], ['6', 'riders on one payment']].forEach(([n, t], i) => {
    const x = M + i * 1.85
    T(s, n, { objectName: `Figure ${i + 1}`, x, y: 2.95, w: 1.6, h: 0.9, fontFace: HEAD, fontSize: 56, color: LIME, charSpacing: -2, valign: 'middle' })
    T(s, t, { objectName: `Figure ${i + 1} label`, x, y: 3.9, w: 1.6, h: 0.6, fontSize: 13, color: SOFT, lineSpacingMultiple: 1.15 })
  })
  s.addNotes(NOTES[4])

  // 6 ── Fraud, edge cases and failure ─────────────────────────────────
  pres.addSection({ title: 'Resilience and reach' })
  s = slide('Content', 'Resilience and reach')
  s.addText('When things\ngo wrong', { placeholder: 'title', w: 6.6, fontSize: 58 })
  T(s, 'Fraud is stopped before money moves. A failure never charges twice.', { objectName: 'Lead', x: 7.75, y: 1.75, w: 4.83, h: 1.2, fontSize: 20, color: SOFT, lineSpacingMultiple: 1.25 })
  const cw6 = (W - 2 * M - 2 * 0.3) / 3
  ;[
    ['Swapped sticker', 'Name and plate show before paying, so a swapped code shows the wrong taxi.'],
    ['Inflated fare', 'The driver sets the fare once. The wallet grant is capped at the quote.'],
    ['Paying twice', 'One payment per session. Status is checked before any retry.'],
    ['Declined or too slow', 'Nothing is charged. The incoming payment expires after 10 minutes.'],
    ['Signal drops', 'The payment is saved and checked on reconnect, never resent blindly.'],
    ['Driver offline', 'The fare still lands in the driver’s wallet and shows on reconnect.'],
  ].forEach(([h, b], i) => card(s, i + 1, M + (i % 3) * (cw6 + 0.3), 3.45 + Math.floor(i / 3) * 1.86, cw6, 1.68, h, b, { t: 19, b: 14, pad: 0.24, bodyY: 0.72 }))
  s.addNotes(NOTES[5])

  // 7 ── Accessibility, low bandwidth, USSD ────────────────────────────
  s = slide('Content Wide', 'Resilience and reach')
  s.addText('Any phone,\nany signal', { placeholder: 'title' })
  pill(s, 'Planned pill', W - M - 3.4, 2.55, 3.4, [{ text: 'USSD: planned', options: { fontSize: 14 } }], 'g-planned')
  const screens = [
    ['Dial the code', [['TaxiPay', true], ['1  Pay a fare'], ['2  Language']], '1'],
    ['Taxi code', [['Taxi code', true], ['on the sticker']], '0142'],
    ['Check driver', [['Abebe K.', true], ['3-A 01422'], ['ETB 15.00']], '1  OK'],
    ['Approve', [['Wallet A', true], ['Pay ETB 15.00'], ['Enter PIN']], '••••'],
    ['SMS receipt', [['Paid', true], ['ETB 15.00'], ['Ref TP-3F9A']], null],
  ]
  const uw = (W - 2 * M - 4 * 0.25) / 5, uy = 3.95, uh = 1.95
  screens.forEach(([label, lines, input], i) => {
    const x = M + i * (uw + 0.25)
    T(s, [{ text: `0${i + 1}  `, options: { fontFace: HEAD, color: LIME } }, { text: label, options: { fontFace: SEMI } }], { objectName: `USSD ${i + 1} label`, x, y: uy - 0.45, w: uw, h: 0.35, fontSize: 15, valign: 'middle' })
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { objectName: `USSD ${i + 1} screen`, x, y: uy, w: uw, h: uh, rectRadius: 0.16, fill: { color: '070914', transparency: 30 }, line: { color: WHITE, transparency: 55, width: 0.75 } })
    T(s, lines.map(([t, b], k) => ({ text: t, options: { fontFace: b ? SEMI : BODY, color: b ? WHITE : SOFT, breakLine: k < lines.length - 1 } })), { objectName: `USSD ${i + 1} text`, x: x + 0.22, y: uy + 0.2, w: uw - 0.44, h: 1.05, fontSize: 14, lineSpacingMultiple: 1.15 })
    if (input) {
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { objectName: `USSD ${i + 1} reply`, x: x + 0.22, y: uy + uh - 0.6, w: uw - 0.44, h: 0.4, rectRadius: 0.08, fill: { color: WHITE, transparency: 94 }, line: { color: LIME, width: 1 } })
      T(s, input, { objectName: `USSD ${i + 1} reply text`, x: x + 0.36, y: uy + uh - 0.6, w: uw - 0.7, h: 0.4, fontSize: 14, fontFace: SEMI, color: LIME, valign: 'middle' })
    } else {
      T(s, 'To rider and driver', { objectName: `USSD ${i + 1} note`, x: x + 0.22, y: uy + uh - 0.6, w: uw - 0.44, h: 0.4, fontSize: 13, color: DIM, valign: 'middle' })
    }
  })
  const fw = (W - 2 * M - 2 * 0.4) / 3
  ;[['3 languages', 'English, Afaan Oromoo, Amharic'], ['210 KB', 'first visit, then it opens offline'], ['Installable', 'from the browser, no app store']].forEach(([v, t], i) => {
    const x = M + i * (fw + 0.4)
    T(s, [{ text: v, options: { fontFace: HEAD, color: LIME, fontSize: 20, breakLine: true } }, { text: t, options: { color: SOFT, fontSize: 14 } }], { objectName: `Access ${i + 1}`, x, y: 6.15, w: fw, h: 0.8, valign: 'top', lineSpacingMultiple: 1.15 })
  })
  s.addNotes(NOTES[6])

  // 8 ── Fees ───────────────────────────────────────────────────────────
  pres.addSection({ title: 'Business' })
  s = slide('Split', 'Business')
  s.addText('Who pays the fee on a 15-birr fare?', { placeholder: 'title', fontSize: 58 })
  ;[['100%', 'of the fare reaches the driver.'], ['0 birr', 'TaxiPay fee per ride during the pilot.'], ['Upfront', 'any wallet fee is shown in the quote, before the rider approves.']].forEach(([v, t], i) => {
    const y = 0.9 + i * 1.4
    T(s, v, { objectName: `Fee ${i + 1} value`, x: 7.75, y, w: 4.9, h: 0.8, fontFace: HEAD, fontSize: 44, color: LIME, charSpacing: -1.5, valign: 'middle' })
    T(s, t, { objectName: `Fee ${i + 1} text`, x: 7.75, y: y + 0.82, w: 4.9, h: 0.45, fontSize: 16, color: SOFT })
  })
  s.addShape(pres.shapes.LINE, { objectName: 'Rule', x: 7.75, y: 5.5, w: 4.85, h: 0, line: { color: WHITE, transparency: 70, width: 0.75 } })
  T(s, [{ text: 'At scale: ', options: { fontFace: SEMI, color: WHITE } }, { text: 'a small flat monthly plan for drivers, cheaper than the fares lost to “no change”, and wallets that waive fees on micro-fares.', options: { color: SOFT } }], { objectName: 'Proposed model', x: 7.75, y: 5.7, w: 4.85, h: 1.4, fontSize: 15, lineSpacingMultiple: 1.25 })
  s.addNotes(NOTES[7])

  // 9 ── Onboarding ─────────────────────────────────────────────────────
  s = slide('Content Alt', 'Business')
  s.addText('Drivers join\nin one visit', { placeholder: 'title' })
  const ow = (W - 2 * M - 3 * 0.3) / 4
  ;[
    ['Register', 'Name, phone, plate and route fare. Two minutes, at the station.'],
    ['Verify', 'An association agent checks ID and licence. The app matches the wallet name.'],
    ['Sticker', 'Tamper-evident QR, a ten-minute walkthrough and one test payment.'],
    ['Pilot', 'Two Jimma routes, weekly feedback. Cash is always accepted.'],
  ].forEach(([h, b], i) => card(s, i + 1, M + i * (ow + 0.3), 3.95, ow, 2.2, h, b, { t: 20, b: 14 }))
  s.addNotes(NOTES[8])

  // 10 ── Thank you ─────────────────────────────────────────────────────
  pres.addSection({ title: 'Close' })
  s = slide('Closing', 'Close')
  T(s, 'Thank you', { objectName: 'Thank you', x: M - 0.08, y: 1.75, w: 9.0, h: 1.9, fontFace: HEAD, fontSize: 118, charSpacing: -6, valign: 'middle' })
  T(s, 'Pay the fare, not in change.', { objectName: 'Tagline', x: M, y: 3.7, w: 8.8, h: 0.9, fontFace: BODY, fontSize: 44, color: LIME, charSpacing: -1.5, valign: 'middle' })
  T(s, 'Questions are welcome. Scan the code to try it yourself.', { objectName: 'Invite', x: M, y: 4.8, w: 8.5, h: 0.5, fontSize: 20, color: SOFT })
  pill(s, 'Team pill', M, 6.25, 5.3, [{ text: 'Presented by:  ', options: { color: SOFT } }, { text: 'Group 6, Jimma University', options: { color: WHITE } }], 'mark')
  const qs = 2.75, qx = W - M - qs, qy = 1.95
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { objectName: 'QR card', x: qx, y: qy, w: qs, h: qs, rectRadius: 0.22, fill: { color: WHITE }, line: { color: WHITE, width: 0.75 } })
  s.addImage({ objectName: 'QR code: taxipay-jimma.pages.dev', path: A + 'qr-site.png', x: qx + 0.25, y: qy + 0.25, w: qs - 0.5, h: qs - 0.5, altText: 'QR code linking to the TaxiPay site' })
  T(s, 'taxipay-jimma.pages.dev', { objectName: 'QR caption', x: qx - 0.6, y: qy + qs + 0.2, w: qs + 0.6, h: 0.4, fontFace: SEMI, fontSize: 16, color: LIME, align: 'right' })
  s.addNotes(NOTES[9])

  await pres.writeFile({ fileName: OUT })
  if (applyTheme) await applyTheme(OUT, THEME)
  console.log('wrote', OUT)
})()
