# TaxiPay Jimma

**Live:** [taxipay-jimma.pages.dev](https://taxipay-jimma.pages.dev) (also [taxipay.sahelyon.com](https://taxipay.sahelyon.com))

Prototype for the Jimma University Open Payments hackathon (Group 6): taxi and bajaj fares paid wallet to wallet over Open Payments and Interledger.

**Two modes, always labelled.** *Live test network* makes real Open Payments calls on the Interledger test network (`wallet.interledger-test.dev`) with play money: see [server/README.md](server/README.md). *Simulated* runs the same flow in the browser and is tagged **Simulated** on every screen. TaxiPay never holds funds or wallet credentials; the client key lives only on the server. Example names, plates and balances are tagged **Example**. Cash stays available.

## Run

```sh
npm install
npm run dev          # http://localhost:5173
```

| Route | What |
|---|---|
| `/` | Website |
| `/#/pay` | Passenger: scan → check → review → wallet consent → processing → receipt |
| `/#/driver` | Driver: register, QR, window sticker, earnings and history |
| `/#/pay/live/:sid` | Live test-network payment: each Open Payments step, and the resources it created |
| `/#/ussd` | USSD preview (planned channel, simulated): dial, taxi code, check, wallet PIN, SMS receipts |
| `/#/design` | Design system: tokens and live components |

Open the passenger and driver apps in two tabs of the same browser. A payment made in one (including from the USSD preview) arrives live in the other. The review screen has **Demo settings** to force a decline or a delayed confirmation.

## Checks

```sh
npm run typecheck && npm run lint && npm test && npm run build
npm run preview &                      # serves dist on :4173
npm run flows                          # end-to-end flows in system Chrome
LANGS=en,om,am npm run shots           # screenshots at 1440/1280/390/360 + overflow and console-error report
node e2e/icons.mjs                     # regenerate PNG icons from public/favicon.svg
```

The e2e scripts use `playwright-core` with the system Chrome (`CHROME_PATH` overrides `/usr/bin/google-chrome`).

## Rules for contributors

- Every amount a person could mistake for real money carries the **Simulated** tag. Example data carries **Example**.
- Never name or show the logo of a real wallet provider. Use Wallet A and Wallet B. (A unit test enforces this for the copy.)
- No invented adoption numbers, partners or endorsements.
- Afaan Oromoo and Amharic copy (`src/i18n/om.ts`, `am.ts`) is a **draft** and needs review by native speakers before anyone sees it.

## Photography

The hero image (`public/img/fare-scan-*`) is an AI-generated illustration, colour graded to the page, and credited as such in the footer.

"Street Lights, Jimma" by Rod Waddington, via Wikimedia Commons, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/). Colour graded and cropped. Credited in the footer.

## Deploy

Two front doors, one backend:

- **Worker** `taxipay-jimma` at taxipay.sahelyon.com: the app plus the Open Payments API (`worker/index.mjs`, sessions in a Durable Object). `npx wrangler deploy`; roll back with `npx wrangler rollback`.
- **Pages** project `taxipay-jimma` at taxipay-jimma.pages.dev: the same app; `pages/_worker.js` passes `/api/*` to the Worker. `npm run deploy:pages`.

Security headers (CSP, HSTS, camera permission for scanning) live in `public/_headers`. Secrets and safeguards: [server/README.md](server/README.md).
