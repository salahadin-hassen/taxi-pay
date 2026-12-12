# TaxiPay Jimma

**Live:** [taxipay.sahelyon.com](https://taxipay.sahelyon.com)

Prototype for the Jimma University Open Payments hackathon (Group 6): taxi and bajaj fares paid wallet to wallet over Open Payments and Interledger.

**Everything is simulated.** No real money moves, no wallet provider is connected, and TaxiPay never holds funds or wallet credentials. Names, plates, wallet addresses, balances and fees are examples. Cash stays available.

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
| `/#/design` | Design system: tokens and live components |

Open the passenger and driver apps in two tabs of the same browser. A payment made in one arrives live in the other. The review screen has **Demo settings** to force a decline or a delayed confirmation.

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

Live at https://taxipay.sahelyon.com, served by the Cloudflare Worker `taxipay-jimma` (static assets only, custom domain set in `wrangler.json`). To publish:

```sh
npx wrangler deploy
```

That runs `npm run build` and uploads `dist/`. Security headers (CSP, HSTS, camera permission for scanning) live in `public/_headers`. To undo a bad deploy: `npx wrangler rollback`.
