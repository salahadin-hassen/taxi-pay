// Local TaxiPay Open Payments server, for development and the Android app on
// the same Wi-Fi. Production runs the same core in the Cloudflare Worker.
//
// Run:  npm run op   (reads server/.env, see server/README.md)
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createOp, handle } from './op-core.mjs'
import { handleDrivers } from './registry.mjs'

const PORT = Number(process.env.PORT ?? 8790)
const APP_URL = (process.env.APP_URL ?? 'http://localhost:5173').replace(/\/$/, '')
const PUBLIC_URL = (process.env.PUBLIC_URL ?? `http://localhost:${PORT}`).replace(/\/$/, '')
const KEY_PATH = process.env.OP_PRIVATE_KEY_PATH

const op = createOp({
  clientWallet: process.env.OP_CLIENT_WALLET_ADDRESS,
  keyId: process.env.OP_KEY_ID,
  privateKey: KEY_PATH ? readFileSync(KEY_PATH, 'utf8') : undefined,
  demoDriverWallet: process.env.OP_DEMO_DRIVER_WALLET,
  demoPassengerWallet: process.env.OP_DEMO_PASSENGER_WALLET,
  lenientHash: process.env.OP_LENIENT_HASH === '1',
  log: (m, x) => console.log(m, x ?? ''),
})

/** Payments in progress. In memory on purpose: restarting clears them. */
const sessions = new Map()
const store = {
  get: async (sid) => sessions.get(sid),
  put: async (s) => void sessions.set(s.id, s),
  claim: async (sid) => {
    const s = sessions.get(sid)
    if (!s || s.status !== 'awaiting_consent' || s.claimed) return null
    s.claimed = true
    return s
  },
}

/** The driver directory, in memory like the sessions. */
const directoryMap = new Map()
const directory = { get: async (id) => directoryMap.get(id), put: async (d) => void directoryMap.set(d.id, d) }

/** New payments per client address: 20 a minute, like the Worker's rate limit. */
const starts = new Map()
const allowStart = (ip) => {
  const now = Date.now()
  const recent = (starts.get(ip) ?? []).filter((t) => now - t < 60_000)
  recent.push(now)
  starts.set(ip, recent)
  return recent.length <= 20
}

createServer(async (req, res) => {
  let body
  if (req.method === 'POST') {
    const chunks = []
    for await (const c of req) chunks.push(c)
    body = Buffer.concat(chunks)
  }
  const request = new Request(new URL(req.url, PUBLIC_URL), { method: req.method, headers: req.headers, body })
  const drivers = new URL(request.url).pathname.startsWith('/api/drivers')
  const response = drivers ? await handleDrivers(directory, request) : await handle(op, store, request, {
    publicUrl: PUBLIC_URL, appUrl: APP_URL, allowedReturn: process.env.ALLOWED_RETURN,
    log: (m, e) => console.error(m, e), allowStart: async () => allowStart(req.socket.remoteAddress ?? 'unknown'),
  })
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}).listen(PORT, () => {
  console.log(`TaxiPay Open Payments server on ${PUBLIC_URL}  (app: ${APP_URL})`)
  console.log(op.configured ? 'Open Payments client configured.' : 'NOT CONFIGURED: copy server/.env.example to server/.env and fill it in')
})
