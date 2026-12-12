// TaxiPay Open Payments core: real calls to the Interledger test network.
// Shared by the local Node server (server/op-server.mjs) and the Cloudflare
// Worker (worker/index.mjs). It holds no state of its own: every step takes a
// session object and returns the updated one, and the caller stores it.
//
//   1. GET  both wallet addresses                (public)
//   2. POST grant: incoming-payment              (driver's auth server, non-interactive)
//   3. POST incoming payment for the fare        (driver's resource server)
//   4. POST grant: quote                         (passenger's auth server, non-interactive)
//   5. POST quote                                (passenger's resource server)
//   6. POST grant: outgoing-payment, interactive (passenger approves in their own wallet)
//   7. POST grant continuation                   (after the wallet redirects back)
//   8. POST outgoing payment                     (passenger's resource server)
//   9. GET  outgoing + incoming payment status   (until the money has arrived)
import { createAuthenticatedClient, createUnauthenticatedClient, isFinalizedGrant, isPendingGrant } from '@interledger/open-payments'

export const httpError = (status, code, message) => Object.assign(new Error(message), { status, code })

const toUrl = (input) => {
  const v = String(input ?? '').trim()
  const url = v.startsWith('$') ? `https://${v.slice(1)}` : v
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:') throw new Error()
    return u.toString().replace(/\/$/, '')
  } catch {
    throw httpError(400, 'bad_wallet_address', `Not a wallet address: ${v}`)
  }
}

// TaxiPay fares are kept in minor units at scale 2. Match the wallet's own scale.
const scaleAmount = (fareMinor, wallet) => ({
  value: String(Math.round((fareMinor / 100) * 10 ** wallet.assetScale)),
  assetCode: wallet.assetCode,
  assetScale: wallet.assetScale,
})

const sha256b64 = async (text) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
}

const walletView = (w) => ({ id: w.id, publicName: w.publicName, assetCode: w.assetCode, assetScale: w.assetScale, authServer: w.authServer, resourceServer: w.resourceServer })
const pick = (q) => q && { debitAmount: q.debitAmount, receiveAmount: q.receiveAmount, expiresAt: q.expiresAt }

/**
 * @param {object} cfg
 * @param {string} [cfg.clientWallet]   TaxiPay's own wallet address on the test network
 * @param {string} [cfg.keyId]          developer key id from that wallet
 * @param {string} [cfg.privateKey]     the matching Ed25519 private key (PEM)
 * @param {string} [cfg.demoDriverWallet]
 * @param {string} [cfg.demoPassengerWallet]
 * @param {boolean} [cfg.lenientHash] log, rather than reject, a wallet approval whose GNAP hash does not match
 * @param {(msg: string, extra?: unknown) => void} [cfg.log]
 */
export function createOp(cfg) {
  const log = cfg.log ?? (() => {})
  const configured = Boolean(cfg.clientWallet && cfg.keyId && cfg.privateKey)
  let authed = null
  let pub = null
  const client = () => {
    if (!configured) throw httpError(503, 'not_configured', 'Open Payments is not configured on this server.')
    authed ??= createAuthenticatedClient({ walletAddressUrl: cfg.clientWallet, keyId: cfg.keyId, privateKey: cfg.privateKey, validateResponses: false })
    return authed
  }
  // Wallet address documents are public: no key needed, so driver checks work before setup is finished.
  const publicClient = () => (pub ??= createUnauthenticatedClient({ validateResponses: false }))

  async function wallet(url) {
    const c = await publicClient()
    try {
      return walletView(await c.walletAddress.get({ url: toUrl(url) }))
    } catch (e) {
      if (e.status === 400) throw e
      throw httpError(404, 'unknown_wallet', `No Open Payments wallet at ${url}`)
    }
  }

  const step = (s, name, detail = {}) => {
    s.steps.push({ name, at: Date.now() })
    log(`[${s.id.slice(0, 8)}] ${name}`, detail.id ?? '')
  }

  /** Steps 1 to 6. `finishUrl(sid)` is where the wallet sends the passenger back. */
  async function start({ driverWallet, passengerWallet, fareMinor, driverId, passengers = 1 }, { finishUrl, returnTo }) {
    if (!Number.isInteger(fareMinor) || fareMinor < 100 || fareMinor > 500_000) throw httpError(400, 'bad_amount', 'Fare out of range')
    const c = await client()
    const s = { id: crypto.randomUUID(), driverId: String(driverId ?? '').slice(0, 40), fareMinor, passengers, steps: [], status: 'awaiting_consent', createdAt: Date.now(), returnTo }

    const receiver = await wallet(driverWallet)
    const sender = await wallet(passengerWallet)
    if (receiver.id === sender.id) throw httpError(400, 'same_wallet', 'The passenger and driver wallets are the same.')
    s.receiver = receiver
    s.sender = sender
    step(s, 'wallet_addresses')

    const inGrant = await c.grant.request({ url: receiver.authServer }, {
      access_token: { access: [{ type: 'incoming-payment', actions: ['create', 'read', 'complete'] }] },
    })
    if (!isFinalizedGrant(inGrant)) throw httpError(502, 'grant_failed', 'Incoming payment grant was not granted')
    s.inToken = inGrant.access_token.value
    step(s, 'grant_incoming')

    const incoming = await c.incomingPayment.create({ url: receiver.resourceServer, accessToken: s.inToken }, {
      walletAddress: receiver.id,
      incomingAmount: scaleAmount(fareMinor, receiver),
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      metadata: { description: `TaxiPay fare · ${s.driverId}` },
    })
    s.incoming = { id: incoming.id, incomingAmount: incoming.incomingAmount, receivedAmount: incoming.receivedAmount }
    step(s, 'incoming_payment', { id: incoming.id })

    const qGrant = await c.grant.request({ url: sender.authServer }, {
      access_token: { access: [{ type: 'quote', actions: ['create', 'read'] }] },
    })
    if (!isFinalizedGrant(qGrant)) throw httpError(502, 'grant_failed', 'Quote grant was not granted')
    const quote = await c.quote.create({ url: sender.resourceServer, accessToken: qGrant.access_token.value }, {
      walletAddress: sender.id, receiver: incoming.id, method: 'ilp',
    })
    s.quote = { id: quote.id, ...pick(quote) }
    step(s, 'quote', { id: quote.id })

    s.nonce = crypto.randomUUID()
    const outGrant = await c.grant.request({ url: sender.authServer }, {
      access_token: {
        access: [{
          type: 'outgoing-payment', actions: ['create', 'read'], identifier: sender.id,
          // The auth server accepts one limit: cap what leaves the passenger's wallet at the quoted amount.
          limits: { debitAmount: quote.debitAmount },
        }],
      },
      interact: { start: ['redirect'], finish: { method: 'redirect', uri: finishUrl(s.id), nonce: s.nonce } },
    })
    if (!isPendingGrant(outGrant)) throw httpError(502, 'grant_failed', 'Expected an interactive grant')
    s.continue = { uri: outGrant.continue.uri, token: outGrant.continue.access_token.value }
    s.interactNonce = outGrant.interact.finish
    step(s, 'grant_outgoing_requested')
    return { session: s, response: { sid: s.id, redirect: outGrant.interact.redirect, quote: pick(quote) } }
  }

  async function hashMatches(s, interactRef, hash) {
    if (!hash) return false
    const base = s.sender.authServer.replace(/\/$/, '')
    // The grant endpoint is the auth server URL; accept it with or without the trailing slash.
    for (const endpoint of [`${base}/`, base]) {
      if ((await sha256b64(`${s.nonce}\n${s.interactNonce}\n${interactRef}\n${endpoint}`)) === hash) return true
    }
    return false
  }

  /** Steps 7 and 8, after the wallet redirects the passenger back. */
  async function finish(s, { interact_ref, hash, result }) {
    if (s.status !== 'awaiting_consent') return s
    if (result === 'grant_rejected' || !interact_ref) {
      s.status = 'declined'
      step(s, 'grant_rejected')
      return s
    }
    const c = await client()
    // GNAP finish hash: proves the redirect came from the passenger's auth server for this grant,
    // so a forged or replayed return link can't complete someone else's payment.
    if (!(await hashMatches(s, interact_ref, hash))) {
      if (!cfg.lenientHash) throw httpError(400, 'bad_interaction_hash', 'The wallet’s approval could not be verified. Nothing was paid.')
      log(`[${s.id.slice(0, 8)}] interaction hash did not match (OP_LENIENT_HASH is on: continuing)`)
    }

    const grant = await c.grant.continue({ url: s.continue.uri, accessToken: s.continue.token }, { interact_ref })
    if (!isFinalizedGrant(grant)) throw httpError(502, 'grant_failed', 'Grant continuation did not finalise')
    s.outToken = grant.access_token.value
    step(s, 'grant_outgoing_approved')

    const out = await c.outgoingPayment.create({ url: s.sender.resourceServer, accessToken: s.outToken }, {
      walletAddress: s.sender.id, quoteId: s.quote.id, metadata: { description: `TaxiPay fare · ${s.driverId}` },
    })
    s.outgoing = { id: out.id, failed: out.failed }
    s.status = 'sending'
    step(s, 'outgoing_payment', { id: out.id })
    return s
  }

  /** Step 9. Never reports success it has not confirmed on the receiving side. */
  async function refresh(s) {
    if (s.status !== 'sending') return s
    const c = await client()
    try {
      const [out, inc] = await Promise.all([
        c.outgoingPayment.get({ url: s.outgoing.id, accessToken: s.outToken }),
        c.incomingPayment.get({ url: s.incoming.id, accessToken: s.inToken }),
      ])
      s.outgoing.failed = out.failed
      s.incoming.receivedAmount = inc.receivedAmount
      if (out.failed) {
        s.status = 'failed'
        step(s, 'outgoing_failed')
      } else if (inc.completed || BigInt(inc.receivedAmount?.value ?? 0) >= BigInt(inc.incomingAmount?.value ?? 1)) {
        s.status = 'completed'
        step(s, 'received')
      }
    } catch (e) {
      // A network blip while checking is not a failure: keep the status and check again.
      log(`[${s.id.slice(0, 8)}] status check failed: ${e.message}`)
    }
    return s
  }

  const view = (s) => ({
    sid: s.id, status: s.status, driverId: s.driverId, fareMinor: s.fareMinor, passengers: s.passengers,
    sender: s.sender && { id: s.sender.id, publicName: s.sender.publicName, assetCode: s.sender.assetCode },
    receiver: s.receiver && { id: s.receiver.id, publicName: s.receiver.publicName, assetCode: s.receiver.assetCode },
    quote: s.quote ? pick(s.quote) : null,
    received: s.incoming?.receivedAmount ?? null,
    incomingPayment: s.incoming?.id ?? null,
    outgoingPayment: s.outgoing?.id ?? null,
    steps: s.steps,
    error: s.error ?? null,
  })

  const health = () => ({
    ok: true, configured, clientWallet: cfg.clientWallet ?? null,
    demoDriverWallet: cfg.demoDriverWallet || null, demoPassengerWallet: cfg.demoPassengerWallet || null,
  })

  return { configured, wallet, start, finish, refresh, view, health }
}

/** Where the wallet may send the passenger back to: the web app, local dev, or listed origins (the Android app). */
export function returnAllowed(u, appUrl, extra = '') {
  try {
    const x = new URL(u)
    // Compare whole origins: a prefix test would let https://app.example.evil.com through.
    return x.origin === new URL(appUrl).origin || /^(localhost|127\.0\.0\.1)$/.test(x.hostname) || extra.split(',').filter(Boolean).some((p) => u.startsWith(p))
  } catch {
    return false
  }
}

/**
 * One request router for both runtimes. `store` has async get(sid), put(session) and
 * claim(sid): claim marks a session as being finished and returns it only to the first
 * caller, so a double-clicked or replayed return link can't create a second payment.
 * `allowStart()` is the caller's rate limit for new payments.
 */
export async function handle(op, store, request, { publicUrl, appUrl, allowedReturn = '', log = () => {}, allowStart = async () => true }) {
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } })
  const u = new URL(request.url)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  const load = async () => {
    const s = await store.get(u.searchParams.get('sid') ?? '')
    if (!s) throw httpError(404, 'unknown_session', 'Payment session not found or expired.')
    return s
  }
  try {
    if (request.method === 'GET' && u.pathname === '/api/op/health') return json(200, op.health())
    if (request.method === 'GET' && u.pathname === '/api/op/wallet') return json(200, await op.wallet(u.searchParams.get('url')))
    if (request.method === 'POST' && u.pathname === '/api/op/start') {
      if (!(await allowStart())) throw httpError(429, 'rate_limited', 'Too many payments started from here. Wait a minute and try again.')
      const raw = await request.text()
      if (raw.length > 10_000) throw httpError(413, 'too_large', 'Body too large')
      let body
      try { body = raw ? JSON.parse(raw) : {} } catch { throw httpError(400, 'bad_json', 'Invalid JSON') }
      const returnTo = body.returnTo && returnAllowed(body.returnTo, appUrl, allowedReturn) ? body.returnTo : `${appUrl}/`
      const { session, response } = await op.start(body, { finishUrl: (sid) => `${publicUrl}/api/op/finish?sid=${sid}`, returnTo })
      await store.put(session)
      return json(200, response)
    }
    if (request.method === 'GET' && u.pathname === '/api/op/finish') {
      const sid = u.searchParams.get('sid') ?? ''
      const s = await store.claim(sid)
      if (!s) {
        // Already finished (or being finished): show its status instead of paying again.
        const seen = await load()
        return new Response(null, { status: 302, headers: { location: `${seen.returnTo}#/pay/live/${seen.id}` } })
      }
      try {
        await op.finish(s, Object.fromEntries(u.searchParams))
      } catch (e) {
        s.status = 'failed'
        s.error = e.description ?? e.message
        log('finish failed', e)
      }
      await store.put(s)
      return new Response(null, { status: 302, headers: { location: `${s.returnTo}#/pay/live/${s.id}` } })
    }
    if (request.method === 'GET' && u.pathname === '/api/op/status') {
      const s = await load()
      const before = s.status
      await op.refresh(s)
      if (s.status !== before) await store.put(s)
      return json(200, op.view(s))
    }
    return json(404, { error: 'not_found' })
  } catch (e) {
    // Our own errors carry a code; anything else came from a wallet or auth server upstream.
    const status = e.code && e.status ? e.status : 502
    if (status >= 500 && status !== 503) log('request failed', e)
    return json(status, { error: e.code ?? 'upstream_error', message: e.description ?? e.message })
  }
}
