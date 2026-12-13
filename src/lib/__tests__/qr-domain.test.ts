import { describe, expect, it } from 'vitest'
import { EXAMPLE_DRIVERS, displayWalletAddress, initials, isEthiopianMobile, isPlausiblePlate, normaliseWalletAddress, shortName, taxiIdFromPlate } from '../domain'
import { parseScanned, payLink, qrMatrix, qrPath } from '../qr'

const driver = EXAMPLE_DRIVERS[0]

describe('QR', () => {
  it('round-trips a pay link with and without a fare', () => {
    expect(parseScanned(payLink(driver, 'https://taxipay.example'))).toEqual({ driverQuery: 'taxi-0142', fareMinor: undefined })
    expect(parseScanned(payLink(driver, 'https://taxipay.example', 1500))).toEqual({ driverQuery: 'taxi-0142', fareMinor: 1500 })
  })
  it('keeps sticker links short so the code stays coarse and easy to scan', () => {
    const link = payLink(driver, 'https://taxipay-jimma.pages.dev')
    expect(link).toBe('https://taxipay-jimma.pages.dev/#/pay/taxi-0142')
    expect(qrMatrix(link).length).toBeLessThanOrEqual(37) // version 5 at error correction Q (the wallet link needed 45)
  })
  it('still reads stickers printed with the wallet in the link', () => {
    expect(parseScanned('https://taxipay-jimma.pages.dev/#/pay/taxi-8980?w=https%3A%2F%2Filp.interledger-test.dev%2Fdriver')).toEqual({ driverQuery: 'taxi-8980', fareMinor: undefined })
  })
  it('ignores a nonsense amount in a link', () => {
    expect(parseScanned('https://x.example/#/pay/taxi-0142?amount=-4')?.fareMinor).toBeUndefined()
    expect(parseScanned('https://x.example/#/pay/taxi-0142?amount=abc')?.fareMinor).toBeUndefined()
  })
  it('accepts wallet addresses and typed taxi codes', () => {
    expect(parseScanned('$wallet.example/taxi-0142')).toEqual({ driverQuery: 'https://wallet.example/taxi-0142' })
    expect(parseScanned(' tx0142 ')).toEqual({ driverQuery: 'TX-0142' })
    expect(parseScanned('TX-0142B')).toEqual({ driverQuery: 'TX-0142B' })
    expect(parseScanned('')).toBeNull()
  })
  it('builds a square matrix and a path with a quiet zone', () => {
    const m = qrMatrix(payLink(driver, 'https://taxipay.example', 1500))
    expect(m.length).toBeGreaterThan(20)
    expect(m.every((row) => row.length === m.length)).toBe(true)
    expect(qrPath(m)).toMatch(/^M/)
  })
})

describe('domain validation', () => {
  it('normalises wallet addresses, https only', () => {
    expect(normaliseWalletAddress('$wallet.example/abebe')).toBe('https://wallet.example/abebe')
    expect(normaliseWalletAddress('https://wallet.example/abebe/')).toBe('https://wallet.example/abebe')
    expect(normaliseWalletAddress('http://wallet.example/abebe')).toBeNull()
    expect(normaliseWalletAddress('javascript:alert(1)')).toBeNull()
    expect(normaliseWalletAddress('wallet')).toBeNull()
    expect(displayWalletAddress('https://wallet.example/abebe')).toBe('$wallet.example/abebe')
  })
  it('validates Ethiopian mobiles', () => {
    for (const ok of ['0911234567', '0711234567', '+251911234567', '0911 234 567']) expect(isEthiopianMobile(ok)).toBe(true)
    for (const bad of ['091123456', '0811234567', '+251811234567', 'abc']) expect(isEthiopianMobile(bad)).toBe(false)
  })
  it('checks plate shape loosely', () => {
    expect(isPlausiblePlate('3-A 01422')).toBe(true)
    expect(isPlausiblePlate('AB')).toBe(false)
    expect(isPlausiblePlate('<script>')).toBe(false)
  })
  it('derives taxi codes that never collide', () => {
    expect(taxiIdFromPlate('3-A 55210')).toEqual({ id: 'taxi-5210', code: 'TX-5210' })
    expect(taxiIdFromPlate('3-A 00142', ['taxi-0142'])).toEqual({ id: 'taxi-0142b', code: 'TX-0142B' })
  })
  it('shortens names for receipts', () => {
    expect(shortName('Abebe Kebede')).toBe('Abebe K.')
    expect(initials('Abebe Kebede')).toBe('AK')
  })
})
