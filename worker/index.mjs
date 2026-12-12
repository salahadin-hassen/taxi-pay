// TaxiPay Worker: serves the built app and runs the Open Payments API at /api/op/*.
//
// Configuration (Cloudflare dashboard or wrangler):
//   vars:    OP_CLIENT_WALLET_ADDRESS, OP_KEY_ID, OP_DEMO_DRIVER_WALLET, OP_DEMO_PASSENGER_WALLET, ALLOWED_RETURN,
//            PROXY_ORIGINS (front doors such as the Pages site, see pages/_worker.js)
//   secret:  OP_PRIVATE_KEY   (the Ed25519 PEM: `npx wrangler secret put OP_PRIVATE_KEY < private.key`)
// Without them the API still answers health and public wallet lookups; payments stay off.
import { DurableObject } from 'cloudflare:workers'
import { createOp, handle } from '../server/op-core.mjs'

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
  async alarm() {
    await this.ctx.storage.deleteAll()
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
    log: (m, x) => console.log(m, x ?? ''),
  })
  cached = { env, op }
  return op
}

const UUID = /^[0-9a-f-]{36}$/
const storeFor = (env) => ({
  get: async (sid) => (UUID.test(sid) ? env.PAYMENT_SESSIONS.get(env.PAYMENT_SESSIONS.idFromName(sid)).read() : null),
  put: async (s) => env.PAYMENT_SESSIONS.get(env.PAYMENT_SESSIONS.idFromName(s.id)).write(s),
})

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/op/')) {
      // A listed front door (the Pages site) may say which public address the passenger is on.
      const fwd = request.headers.get('x-taxipay-origin')
      const origin = fwd && (env.PROXY_ORIGINS ?? '').split(',').includes(fwd) ? fwd : url.origin
      return handle(opFor(env), storeFor(env), request, {
        publicUrl: origin, appUrl: origin, allowedReturn: env.ALLOWED_RETURN ?? '',
        log: (m, e) => console.error(m, e?.stack ?? e),
      })
    }
    return env.ASSETS.fetch(request)
  },
}
