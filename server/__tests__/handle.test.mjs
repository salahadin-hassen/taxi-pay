import { describe, expect, it } from 'vitest'
import { handle, returnAllowed } from '../op-core.mjs'

const APP = 'https://taxipay.example'
const opts = (extra = {}) => ({ publicUrl: APP, appUrl: APP, ...extra })

/** The same in-memory store as server/op-server.mjs. */
function memoryStore() {
  const sessions = new Map()
  return {
    sessions,
    get: async (sid) => sessions.get(sid),
    put: async (s) => void sessions.set(s.id, s),
    claim: async (sid) => {
      const s = sessions.get(sid)
      if (!s || s.status !== 'awaiting_consent' || s.claimed) return null
      s.claimed = true
      return s
    },
  }
}

/** Stands in for the Open Payments client: counts how many outgoing payments it would create. */
function fakeOp() {
  const op = {
    payments: 0,
    start: async (_body, { returnTo }) => {
      const session = { id: crypto.randomUUID(), status: 'awaiting_consent', steps: [], returnTo }
      return { session, response: { sid: session.id, redirect: 'https://wallet.example/consent' } }
    },
    finish: async (s) => {
      await new Promise((r) => setTimeout(r, 5)) // the wallet round trip
      op.payments++
      s.status = 'sending'
      return s
    },
    refresh: async (s) => s,
    view: (s) => ({ sid: s.id, status: s.status }),
    health: () => ({ ok: true }),
    wallet: async () => ({}),
  }
  return op
}

const start = (op, store, extra) =>
  handle(op, store, new Request(`${APP}/api/op/start`, { method: 'POST', body: JSON.stringify({ returnTo: `${APP}/` }) }), opts(extra))
const finish = (op, store, sid) => handle(op, store, new Request(`${APP}/api/op/finish?sid=${sid}&interact_ref=r&hash=h`), opts())

describe('payment sessions', () => {
  it('creates one payment when the wallet sends the rider back twice at once', async () => {
    const op = fakeOp()
    const store = memoryStore()
    const { sid } = await (await start(op, store)).json()
    const [a, b] = await Promise.all([finish(op, store, sid), finish(op, store, sid)])
    expect(op.payments).toBe(1)
    for (const r of [a, b]) {
      expect(r.status).toBe(302)
      expect(r.headers.get('location')).toBe(`${APP}/#/pay/live/${sid}`)
    }
  })

  it('does not finish again after a payment was sent', async () => {
    const op = fakeOp()
    const store = memoryStore()
    const { sid } = await (await start(op, store)).json()
    await finish(op, store, sid)
    await finish(op, store, sid)
    expect(op.payments).toBe(1)
  })

  it('marks the payment failed, not paid, when finishing throws', async () => {
    const op = { ...fakeOp(), finish: async () => { throw new Error('The wallet’s approval could not be verified.') } }
    const store = memoryStore()
    const { sid } = await (await start(op, store)).json()
    await finish(op, store, sid)
    expect(store.sessions.get(sid)).toMatchObject({ status: 'failed', error: 'The wallet’s approval could not be verified.' })
  })

  it('answers 404 for an unknown session', async () => {
    const r = await finish(fakeOp(), memoryStore(), crypto.randomUUID())
    expect(r.status).toBe(404)
  })

  it('refuses new payments past the rate limit', async () => {
    const r = await start(fakeOp(), memoryStore(), { allowStart: async () => false })
    expect(r.status).toBe(429)
    expect((await r.json()).error).toBe('rate_limited')
  })
})

describe('return addresses', () => {
  it('only sends riders back to the app or listed origins', () => {
    expect(returnAllowed(`${APP}/`, APP)).toBe(true)
    expect(returnAllowed('http://localhost:5173/', APP)).toBe(true)
    expect(returnAllowed('https://localhost/', APP, 'https://localhost/')).toBe(true)
    expect(returnAllowed('https://evil.example/', APP)).toBe(false)
    expect(returnAllowed('https://taxipay.example.evil.com/', APP)).toBe(false)
    expect(returnAllowed('not a url', APP)).toBe(false)
  })
})
