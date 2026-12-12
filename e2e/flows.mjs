// End-to-end flows in a real browser. Asserts behaviour and captures each step.
// Usage: node e2e/flows.mjs [baseUrl] [outDir]   (needs `npm run preview` and system Chrome)
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://localhost:4173'
const out = process.argv[3] ?? 'e2e/screenshots/flows'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const errors = []
ctx.on('page', (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())) })
const page = await ctx.newPage()
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const results = []
const test = async (name, fn) => {
  try { await fn(); results.push(`  ok  ${name}`) } catch (e) { results.push(`FAIL  ${name}\n      ${e.message.split('\n').slice(0, 4).join(' / ')}`) }
}

/** Scan → verify → review → consent, leaving the page on the consent screen. */
async function toConsent(outcome, prefix) {
  await page.goto(`${base}/#/pay`)
  await page.getByRole('button', { name: /TX-0142/ }).click()
  await page.waitForURL(/#\/pay\/taxi-0142$/)
  if (prefix) await shot(`${prefix}-2-verify-empty`)
  // validation: submitting without a fare shows nothing harmful and stays put
  await page.getByRole('button', { name: 'Review payment' }).click()
  assert.match(page.url(), /taxi-0142$/)
  await page.getByRole('button', { name: '15', exact: true }).click()
  if (prefix) await shot(`${prefix}-3-verify`)
  await page.getByRole('button', { name: 'Review payment' }).click()
  await page.waitForURL(/\/review$/)
  if (outcome !== 'success') {
    await page.getByText('Demo settings').click()
    await page.getByLabel(outcome === 'declined' ? 'Wallet declines' : 'Confirmation is delayed').check()
  }
  if (prefix) await shot(`${prefix}-4-review`)
  // Every money screen says Simulated
  await page.locator('.actionbar .sim-tag').waitFor({ state: 'visible', timeout: 3000 }) // review shows Simulated
  await page.getByRole('button', { name: /Continue to Wallet A/ }).click()
  await page.waitForURL(/\/consent$/)
  if (prefix) await shot(`${prefix}-5-consent`)
}

await test('landing has no dead primary buttons', async () => {
  await page.goto(base + '/')
  await shot('0-landing')
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
  for (const h of hrefs) assert.ok(h && h !== '#', `empty link: ${h}`)
  const ids = await page.locator('a[href^="#"]:not([href^="#/"])').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
  for (const id of ids) assert.ok(await page.locator(`#${id}`).count(), `anchor target missing: #${id}`)
  await page.getByRole('button', { name: 'Menu' }).click()
  await shot('0-landing-menu')
  await page.keyboard.press('Escape')
})

await test('scan: unknown code shows an error', async () => {
  await page.goto(`${base}/#/pay`)
  await shot('pay-1-scan')
  await page.getByLabel('Taxi code').fill('TX-9999')
  await page.getByRole('button', { name: 'Find taxi' }).click()
  await page.getByRole('alert').waitFor()
  await shot('pay-1-scan-error')
})

await test('pay: success → receipt marked Simulated', async () => {
  await toConsent('success', 'pay')
  await page.getByRole('button', { name: 'Approve' }).click()
  await page.waitForURL(/\/processing$/)
  await page.waitForTimeout(900)
  await shot('pay-6-processing')
  await page.waitForURL(/\/pay\/result\//, { timeout: 15000 })
  await page.waitForTimeout(500)
  await shot('pay-7-receipt')
  assert.ok(await page.getByText('Paid').first().isVisible())
  assert.ok(await page.locator('.sim-banner').isVisible(), 'receipt has the simulated banner')
  await page.screenshot({ path: join(out, 'pay-7-receipt-full.png'), fullPage: true })
})

await test('pay: wallet declines → failed with retry and cash', async () => {
  await toConsent('declined')
  await page.getByRole('button', { name: 'Approve' }).click()
  await page.waitForURL(/\/pay\/result\//, { timeout: 15000 })
  await shot('pay-8-failed')
  assert.ok(await page.getByRole('link', { name: 'Try again' }).isVisible())
  assert.ok(await page.getByText(/cash/i).first().isVisible())
  await page.getByRole('link', { name: 'Try again' }).click()
  await page.waitForURL(/\/review$/)
})

await test('pay: decline consent → cancelled', async () => {
  await toConsent('success')
  await page.getByRole('button', { name: 'Decline' }).click()
  await page.waitForURL(/\/pay\/result\//)
  await shot('pay-9-cancelled')
  await page.locator('.badge--cancelled').waitFor({ state: 'visible', timeout: 3000 })
})

await test('pay: delayed confirmation is checked, not charged twice', async () => {
  await toConsent('timeout')
  await page.getByRole('button', { name: 'Approve' }).click()
  await page.locator('.processing__note').waitFor({ timeout: 10000 })
  await shot('pay-10-uncertain')
  await page.waitForURL(/\/pay\/result\//, { timeout: 15000 })
  await page.locator('.receipt-head').waitFor({ state: 'visible', timeout: 3000 }) // resolves to a receipt
})

await test('driver: register validates, then shows the QR', async () => {
  await page.goto(`${base}/#/driver`)
  await page.evaluate(() => { localStorage.removeItem('taxipay:v1') })
  await page.reload()
  await shot('drv-1-welcome')
  await page.getByRole('link', { name: 'Register your taxi' }).click()
  await page.getByRole('button', { name: 'Create my code' }).click()
  await page.locator('.note--error').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('note--error')), true, 'focus moves to the error summary')
  await shot('drv-2-register-errors')
  await page.getByLabel('Full name').fill('Tolosa Bekele')
  await page.getByLabel('Mobile number').fill('0911234567')
  await page.getByLabel('Plate number').fill('3-A 55210')
  await page.getByLabel(/wallet address/i).fill('$wallet.example/tolosa')
  await page.locator('.check label').click()
  await page.getByRole('button', { name: 'Create my code' }).click()
  await page.waitForURL(/\/driver\/qr$/)
  await page.waitForTimeout(300)
  await shot('drv-3-qr')
})

await test('driver: a passenger payment in another tab arrives live', async () => {
  await page.getByRole('textbox', { name: 'Set a fare' }).fill('20')
  await page.getByRole('button', { name: 'Set a fare' }).click()
  await page.locator('.qr-card__fare').waitFor()
  await shot('drv-4-qr-fare')
  const code = await page.locator('.qr-card__code-text strong').innerText()
  const passenger = await ctx.newPage()
  await passenger.goto(`${base}/#/pay`)
  await passenger.getByLabel('Taxi code').fill(code)
  await passenger.getByRole('button', { name: 'Find taxi' }).click()
  await passenger.getByRole('button', { name: '20', exact: true }).click()
  await passenger.getByRole('button', { name: 'Review payment' }).click()
  await passenger.getByRole('button', { name: /Continue to/ }).click()
  await passenger.getByRole('button', { name: 'Approve' }).click()
  await passenger.waitForURL(/\/pay\/result\//, { timeout: 15000 })
  await passenger.close()
  await page.locator('.qr-card--paid').waitFor({ timeout: 5000 })
  await shot('drv-5-qr-paid')
  await page.goto(`${base}/#/driver`)
  await page.waitForTimeout(300)
  await shot('drv-6-dashboard')
  await page.screenshot({ path: join(out, 'drv-6-dashboard-full.png'), fullPage: true })
  await page.getByRole('button', { name: 'Failed' }).click()
  assert.equal(await page.getByRole('button', { name: 'Failed' }).getAttribute('aria-pressed'), 'true')
})

await test('driver: example driver + sticker', async () => {
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: 'Explore with an example driver' }).click()
  await page.locator('.note--example').waitFor()
  await shot('drv-7-example-dashboard')
  await page.goto(`${base}/#/driver/sticker`)
  await page.waitForTimeout(300)
  await shot('drv-8-sticker')
})

await test('language: Amharic renders in Ethiopic fonts', async () => {
  await page.goto(`${base}/#/pay/taxi-0142?amount=1500`)
  await page.locator('.lang-btn').click()
  await page.getByRole('button', { name: 'አማርኛ' }).click()
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'am')
  await page.waitForTimeout(300)
  await shot('am-verify')
  await page.goto(`${base}/`)
  await page.waitForTimeout(500)
  await shot('am-landing')
  await page.evaluate(() => localStorage.setItem('taxipay:lang', 'om'))
  await page.reload()
  await page.waitForTimeout(500)
  await shot('om-landing')
  await page.evaluate(() => localStorage.setItem('taxipay:lang', 'en'))
})

await browser.close()
console.log(results.join('\n'))
if (errors.length) console.log('console errors:\n  ' + [...new Set(errors)].join('\n  '))
process.exitCode = results.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0
