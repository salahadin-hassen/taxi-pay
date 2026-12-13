// TaxiPay Worker: serves the built app and runs the Open Payments API at /api/op/*.
//
// Configuration (Cloudflare dashboard or wrangler):
//   vars:    OP_CLIENT_WALLET_ADDRESS, OP_KEY_ID, OP_DEMO_DRIVER_WALLET, OP_DEMO_PASSENGER_WALLET, ALLOWED_RETURN,
//            PROXY_ORIGINS (front doors such as the Pages site, see pages/_worker.js)
//            OP_LENIENT_HASH=1 only to debug a wallet whose approval hash doesn't verify
//   binding: START_LIMIT (rate limit on new payments, per client address)
//   secret:  OP_PRIVATE_KEY   (the Ed25519 PEM: `npx wrangler secret put OP_PRIVATE_KEY < private.key`)
// Without them the API still answers health and public wallet lookups; payments stay off.
import { DurableObject } from 'cloudflare:workers'
import { createOp, handle } from '../server/op-core.mjs'
import { handleDrivers } from '../server/registry.mjs'

const SESSION_TTL_MS = 60 * 60_000

/** One instance per payment session: strongly consistent, deleted an hour after its last write. */
export class PaymentSession extends DurableObject {
  async read() {
    return (await this.ctx.storage.get('s')) ?? null
  }
  async write(s) {
    await this.ctx.storage.put('s', s)
    await this.ctx.storage.setAlarm(Date.now() + SESSION_TTL_MS)
  }
  /** Atomic: only the first caller gets the session back, so a payment can't be finished twice. */
  async claim() {
    const s = await this.ctx.storage.get('s')
    if (!s || s.status !== 'awaiting_consent' || s.claimed) return null
    s.claimed = true
    await this.ctx.storage.put('s', s)
    return s
  }
  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}

/** The driver directory: one instance, one key per taxi id. */
export class DriverDirectory extends DurableObject {
  async read(id) {
    return (await this.ctx.storage.get(`d:${id}`)) ?? null
  }
  async write(d) {
    await this.ctx.storage.put(`d:${d.id}`, d)
  }
}

let cached = null
const opFor = (env) => {
  if (cached?.env === env) return cached.op
  const op = createOp({
    clientWallet: env.OP_CLIENT_WALLET_ADDRESS,
    keyId: env.OP_KEY_ID,
    privateKey: env.OP_PRIVATE_KEY,
    demoDriverWallet: env.OP_DEMO_DRIVER_WALLET,
    demoPassengerWallet: env.OP_DEMO_PASSENGER_WALLET,
    lenientHash: env.OP_LENIENT_HASH === '1',
    log: (m, x) => console.log(m, x ?? ''),
  })
  cached = { env, op }
  return op
}

const UUID = /^[0-9a-f-]{36}$/
const session = (env, sid) => env.PAYMENT_SESSIONS.get(env.PAYMENT_SESSIONS.idFromName(sid))
const storeFor = (env) => ({
  get: async (sid) => (UUID.test(sid) ? session(env, sid).read() : null),
  put: async (s) => session(env, s.id).write(s),
  claim: async (sid) => (UUID.test(sid) ? session(env, sid).claim() : null),
})

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const ip = request.headers.get('cf-connecting-ip') || 'unknown'
    if (url.pathname === '/api/drivers' || url.pathname.startsWith('/api/drivers/')) {
      const dir = env.DRIVER_DIRECTORY.get(env.DRIVER_DIRECTORY.idFromName('directory'))
      const fwdIp = (env.PROXY_ORIGINS ?? '').split(',').includes(request.headers.get('x-taxipay-origin') ?? '') && request.headers.get('x-taxipay-client-ip')
      return handleDrivers({ get: (id) => dir.read(id), put: (d) => dir.write(d) }, request, {
        allowPublish: async () => !env.START_LIMIT || (await env.START_LIMIT.limit({ key: `driver:${fwdIp || ip}` })).success,
      })
    }
    if (url.pathname.startsWith('/api/op/')) {
      // A listed front door (the Pages site) may say which public address the passenger is on.
      const fwd = request.headers.get('x-taxipay-origin')
      const proxied = Boolean(fwd && (env.PROXY_ORIGINS ?? '').split(',').includes(fwd))
      const origin = proxied ? fwd : url.origin
      // Rate limit new payments per client address (the front door passes the rider's own).
      const client = (proxied && request.headers.get('x-taxipay-client-ip')) || ip
      const allowStart = async () => !env.START_LIMIT || (await env.START_LIMIT.limit({ key: `start:${client}` })).success
      return handle(opFor(env), storeFor(env), request, {
        publicUrl: origin, appUrl: origin, allowedReturn: env.ALLOWED_RETURN ?? '',
        log: (m, e) => console.error(m, e?.stack ?? e), allowStart,
      })
    }
    return env.ASSETS.fetch(request)
  },
}
