// TaxiPay driver directory: what a passenger's phone needs to check a taxi it
// has never seen (name, plate, vehicle, route, standard fare, wallet address),
// so a sticker printed on one device works when anyone scans it.
//
//   GET  /api/drivers/:idOrCode   → the public driver card, or 404
//   POST /api/drivers             → publish a driver registered in the app
//
// Phone numbers are never sent or stored here. A taxi id belongs to the first
// wallet that claims it: a later publish with a different wallet is refused, so
// nobody can point an existing sticker at their own wallet.
// `store` has async get(id) and put(driver).

const ID = /^taxi-\d{4}[a-z]?$/
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } })

/** "TX-0142", "0142", "taxi-0142" → "taxi-0142" */
export function toDriverId(input) {
  const v = String(input ?? '').trim().toLowerCase().replace(/\s+/g, '')
  const m = /^(?:taxi-|tx-?)?(\d{4}[a-z]?)$/.exec(v)
  return m ? `taxi-${m[1]}` : null
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Only the public fields, checked. Returns null when something required is missing or malformed. */
export function cleanDriver(body) {
  const id = toDriverId(body?.id)
  const name = str(body?.name, 60)
  const plate = str(body?.plate, 14).toUpperCase()
  const vehicle = body?.vehicle === 'bajaj' ? 'bajaj' : body?.vehicle === 'minibus' ? 'minibus' : null
  const route = str(body?.route, 80) || undefined
  const fare = body?.fareMinor
  const fareMinor = Number.isInteger(fare) && fare >= 100 && fare <= 500_000 ? fare : undefined
  let walletAddress = null
  try {
    const u = new URL(str(body?.walletAddress, 200))
    if (u.protocol === 'https:' && u.hostname.includes('.')) walletAddress = u.toString().replace(/\/$/, '')
  } catch { /* invalid */ }
  if (!id || !ID.test(id) || name.length < 2 || plate.length < 4 || !vehicle || !walletAddress) return null
  return { id, code: `TX-${id.slice(5).toUpperCase()}`, name, plate, vehicle, route, fareMinor, walletAddress, example: false }
}

export async function handleDrivers(store, request, { allowPublish = async () => true } = {}) {
  const u = new URL(request.url)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  try {
    if (request.method === 'GET' && u.pathname.startsWith('/api/drivers/')) {
      const id = toDriverId(decodeURIComponent(u.pathname.slice('/api/drivers/'.length)))
      const d = id && (await store.get(id))
      return d ? json(200, d) : json(404, { error: 'unknown_taxi', message: 'No taxi with that code.' })
    }
    if (request.method === 'POST' && u.pathname === '/api/drivers') {
      if (!(await allowPublish())) return json(429, { error: 'rate_limited', message: 'Too many registrations from here. Wait a minute.' })
      const raw = await request.text()
      if (raw.length > 4_000) return json(413, { error: 'too_large', message: 'Body too large' })
      let body
      try { body = JSON.parse(raw) } catch { return json(400, { error: 'bad_json', message: 'Invalid JSON' }) }
      const d = cleanDriver(body)
      if (!d) return json(400, { error: 'bad_driver', message: 'Name, plate, vehicle, taxi code and an https wallet address are required.' })
      const existing = await store.get(d.id)
      if (existing && existing.walletAddress !== d.walletAddress) {
        return json(409, { error: 'taken', message: `${d.code} belongs to another wallet.` })
      }
      await store.put({ ...d, publishedAt: existing?.publishedAt ?? Date.now() })
      return json(existing ? 200 : 201, d)
    }
    return json(404, { error: 'not_found' })
  } catch (e) {
    return json(500, { error: 'server_error', message: e?.message ?? String(e) })
  }
}
