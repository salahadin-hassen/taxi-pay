# Live payments on the Interledger test network

The TaxiPay app normally simulates payments. With this server running, the review
screen offers **Live test network**: real Open Payments calls between two real
wallets on the Interledger test network. It's play money with no real value.

## One-time setup (about 10 minutes)

1. Go to https://wallet.interledger-test.dev and sign up. Create an account
   (any currency). The test wallet gives you play money.
2. In that account, create **three wallet addresses**, for example:
   - `taxipay`: TaxiPay itself, the Open Payments *client*
   - `taxipay-driver`: the driver who gets paid (the example taxi TX-0142)
   - `taxipay-passenger`: the passenger who pays
   For a cross-currency demo, put the driver and the passenger in accounts with
   different currencies.
3. Open **Settings → Developer Keys**, expand the `taxipay` wallet address and
   click **Generate public & private key**. The private key downloads as a file.
   Copy the **key ID** shown on screen.
4. Move the downloaded key to `server/private.key`. It's gitignored; never commit it.
5. `cp server/.env.example server/.env`, then fill in the wallet address URLs
   (they look like `https://ilp.interledger-test.dev/taxipay`) and the key ID.

## Run

```sh
npm run op     # Open Payments server on :8790
npm run dev    # app on :5173, /api is proxied to the server
```

Pay a fare as usual (example taxi TX-0142). On the review screen choose
**Live test network** and continue. The test wallet asks you to approve the payment
(log in as the account that owns the passenger wallet). Once you approve it, you're
sent back to TaxiPay, which shows each protocol step and only reports "paid" when
the driver's wallet has received the money. Open `/#/driver` in another tab,
signed in as the example driver, and the payment arrives there too.

## Production (taxipay.sahelyon.com)

The Cloudflare Worker (`worker/index.mjs`) runs the same code as the local server
(`server/op-core.mjs`) at `/api/op/*`, with each payment session kept in its own
Durable Object for an hour. Without configuration it still answers wallet lookups,
so driver registration checks real wallet addresses; live payments stay hidden.

To turn on live payments, after the setup above:

```sh
npx wrangler secret put OP_PRIVATE_KEY < server/private.key
npx wrangler deploy --var OP_CLIENT_WALLET_ADDRESS:https://ilp.interledger-test.dev/taxipay \
  --var OP_KEY_ID:<key id> \
  --var OP_DEMO_DRIVER_WALLET:https://ilp.interledger-test.dev/taxipay-driver \
  --var OP_DEMO_PASSENGER_WALLET:https://ilp.interledger-test.dev/taxipay-passenger
```

The Android app can then use the live site directly, without a laptop on the same Wi-Fi:
`VITE_API_BASE=https://taxipay.sahelyon.com npm run android`.

## What the server does

`server/op-core.mjs` runs on the server and holds the private key, so the browser never sees it. It
resolves both wallet addresses, gets a grant and creates an incoming payment on
the driver's wallet, gets a quote from the passenger's wallet, requests an
interactive outgoing-payment grant capped at the quote, continues the grant
after the passenger approves, creates the outgoing payment, and polls both sides
until the money has arrived.

The local server keeps sessions in memory, so restarting it forgets payments in
progress.

### Safeguards

- **One payment per session.** Finishing claims the session atomically (a Durable Object in
  production), so a double-tapped or replayed return link can't create a second outgoing payment.
  The wallet grant is also capped at the quoted debit amount.
- **Verified approval.** The GNAP `hash` on the wallet's return link must match this grant's
  nonces, or nothing is paid. Set `OP_LENIENT_HASH=1` only to debug a wallet whose hash doesn't verify.
- **Return addresses.** The wallet only sends riders back to the app's own origin or a listed one
  (`ALLOWED_RETURN`), compared as whole origins.
- **Rate limit.** 20 new payments a minute per client address (`START_LIMIT` in `wrangler.json`).
- **No self-payment.** The passenger and driver wallets must differ.
- Sessions expire an hour after their last change, and incoming payments after 10 minutes.

### Driver directory

`server/registry.mjs` (`/api/drivers`) holds each registered taxi's public card: name, plate, vehicle,
route, standard fare and wallet address, never the phone number. Registering publishes it, and the app
republishes this phone's taxis whenever it opens, so a sticker printed on one phone works when any
passenger scans it or types its code (app or USSD). A taxi code belongs to the first wallet that
publishes it; another wallet gets the next letter (TX-0142B). Stored in a Durable Object in production,
in memory locally.

`npm test` covers the session, return-address and directory rules (`server/__tests__`).

## On phones

**Installable web app.** Open the site in Chrome on Android (or Safari on iPhone) and
choose *Add to home screen*. It opens full screen at the pay screen. After the
first visit it also opens with no signal, and shows what being offline means for
the payment.

**Android app (APK).** Build it with the server's address on your Wi-Fi:

```sh
VITE_API_BASE=http://192.168.0.168:8790 npm run android
# → android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/debug/app-debug.apk   # or copy the file to the phone
```

For live payments from the phone, run the server so the phone can reach it,
on the same Wi-Fi as the laptop:

```sh
PUBLIC_URL=http://192.168.0.168:8790 npm run op
```

If your laptop's address changes, replace 192.168.0.168 in the build command,
in `PUBLIC_URL` and in `capacitor.config.json` (`allowNavigation`).
