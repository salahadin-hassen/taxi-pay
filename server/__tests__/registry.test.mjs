import { describe, expect, it } from 'vitest'
import { cleanDriver, handleDrivers, toDriverId } from '../registry.mjs'

const API = 'https://taxipay.example/api/drivers'
const memory = () => {
  const m = new Map()
  return { m, get: async (id) => m.get(id), put: async (d) => void m.set(d.id, d) }
}
const driver = (extra = {}) => ({
  id: 'taxi-8980', name: 'Abebe Kebede', plate: 'or-3-a4812', vehicle: 'minibus', fareMinor: 1500,
  walletAddress: 'https://ilp.interledger-test.dev/taxipay-jimma-driver', phone: '0911000000', ...extra,
})
const post = (store, body, opts) => handleDrivers(store, new Request(API, { method: 'POST', body: JSON.stringify(body) }), opts)
const get = (store, q) => handleDrivers(store, new Request(`${API}/${q}`))

describe('driver directory', () => {
  it('reads taxi codes in every form people type them', () => {
    for (const q of ['TX-8980', 'tx8980', '8980', 'taxi-8980', ' TX-8980 ']) expect(toDriverId(q)).toBe('taxi-8980')
    expect(toDriverId('TX-0142B')).toBe('taxi-0142b')
    expect(toDriverId('https://evil.example')).toBeNull()
  })

  it('publishes the public card only, never the phone number', async () => {
    const store = memory()
    const r = await post(store, driver())
    expect(r.status).toBe(201)
    const saved = store.m.get('taxi-8980')
    expect(saved).toMatchObject({ code: 'TX-8980', plate: 'OR-3-A4812', example: false })
    expect(saved.phone).toBeUndefined()
  })

  it('finds a published taxi by its code from any phone', async () => {
    const store = memory()
    await post(store, driver())
    const r = await get(store, 'TX-8980')
    expect(r.status).toBe(200)
    expect((await r.json()).name).toBe('Abebe Kebede')
    expect((await get(store, '9999')).status).toBe(404)
  })

  it('refuses to point an existing taxi at another wallet', async () => {
    const store = memory()
    await post(store, driver())
    const r = await post(store, driver({ walletAddress: 'https://ilp.interledger-test.dev/someone-else' }))
    expect(r.status).toBe(409)
    expect(store.m.get('taxi-8980').walletAddress).toBe('https://ilp.interledger-test.dev/taxipay-jimma-driver')
  })

  it('lets the same wallet update its own card', async () => {
    const store = memory()
    await post(store, driver())
    expect((await post(store, driver({ fareMinor: 2000 }))).status).toBe(200)
    expect(store.m.get('taxi-8980').fareMinor).toBe(2000)
  })

  it('rejects incomplete or unsafe cards', () => {
    expect(cleanDriver(driver({ walletAddress: 'http://insecure.example/x' }))).toBeNull()
    expect(cleanDriver(driver({ id: '../../etc' }))).toBeNull()
    expect(cleanDriver(driver({ vehicle: 'helicopter' }))).toBeNull()
    expect(cleanDriver(driver({ name: '' }))).toBeNull()
  })

  it('is rate limited', async () => {
    expect((await post(memory(), driver(), { allowPublish: async () => false })).status).toBe(429)
  })
})
