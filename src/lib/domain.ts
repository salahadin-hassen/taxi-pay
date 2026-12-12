/** Domain types shared by the passenger app, the driver app and the landing page. */

export type VehicleType = 'minibus' | 'bajaj'

export type Driver = {
  id: string            // short taxi code, e.g. "taxi-0142"
  code: string          // what a passenger can type: "TX-0142"
  name: string
  phone?: string
  vehicle: VehicleType
  plate: string
  route?: string
  walletAddress: string // Open Payments wallet address URL
  fareMinor?: number    // the route's standard fare, set once by the driver: no typing at the roadside
  example: boolean      // true for the built-in example drivers
}

export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'cancelled'

export type Transaction = {
  id: string
  ref: string
  driverId: string
  driverName: string
  plate: string
  receiveMinor: number   // what the driver receives (the fare)
  feeMinor: number
  debitMinor: number     // what the passenger's wallet is debited
  senderWallet: string   // "Wallet A" etc.
  status: PaymentStatus
  failureReason?: FailureReason
  createdAt: number
  simulated: boolean     // true unless it ran on the Interledger test network
  live?: LiveRecord      // present for real test-network payments
  example: boolean       // seeded example data, not created by a person in this session
}

/** A payment that really ran on the Interledger test network (play money). */
export type LiveRecord = { sid: string; received: string; debited: string; incomingPayment: string; outgoingPayment: string }

export type FailureReason = 'declined' | 'expired' | 'timeout'

/** Example passenger wallets. Generic on purpose: no real provider is integrated. */
export type SenderWallet = {
  id: 'wallet-a' | 'wallet-b'
  label: string
  address: string
  feeBasisPoints: number
  exampleBalanceMinor: number
}

export const SENDER_WALLETS: SenderWallet[] = [
  { id: 'wallet-a', label: 'Wallet A', address: 'https://wallet-a.example/passenger', feeBasisPoints: 0, exampleBalanceMinor: 24_000 },
  { id: 'wallet-b', label: 'Wallet B', address: 'https://wallet-b.example/passenger', feeBasisPoints: 100, exampleBalanceMinor: 8_650 },
]

export const EXAMPLE_DRIVERS: Driver[] = [
  {
    id: 'taxi-0142', code: 'TX-0142', name: 'Abebe Kebede', vehicle: 'minibus', plate: '3-A 01422',
    route: 'Merkato – Jimma University', walletAddress: 'https://wallet.example/taxi-0142', fareMinor: 1500, example: true,
  },
  {
    id: 'taxi-0219', code: 'TX-0219', name: 'Chaltu Gemechu', vehicle: 'bajaj', plate: '3-B 20519',
    route: 'Hermata – Ajip', walletAddress: 'https://wallet.example/taxi-0219', fareMinor: 2000, example: true,
  },
]

/** "Abebe Kebede" → "AK" */
export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]?.toUpperCase() ?? '').join('')

/** "Abebe Kebede" → "Abebe K." — what a passenger sees. */
export const shortName = (name: string) => {
  const [first, last] = name.trim().split(/\s+/)
  return last ? `${first} ${[...last][0]}.` : first
}

/** Accept "$wallet.example/taxi-0142" (payment pointer) or an https URL; return the https form. */
export function normaliseWalletAddress(input: string): string | null {
  const v = input.trim()
  if (/^\$[a-z0-9.-]+\.[a-z]{2,}(\/[\w./-]*)?$/i.test(v)) return `https://${v.slice(1)}`
  try {
    const u = new URL(v)
    if (u.protocol !== 'https:' || !u.hostname.includes('.')) return null
    return u.toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

/** "https://wallet.example/taxi-0142" → "$wallet.example/taxi-0142" for display. */
export const displayWalletAddress = (url: string) => url.replace(/^https:\/\//, '$')

/** Plates are free-form enough across regions that we only check shape: 4–14 letters, digits, spaces or dashes, with at least 3 digits. */
export const isPlausiblePlate = (plate: string) =>
  /^[\p{L}\p{N} -]{4,14}$/u.test(plate.trim()) && (plate.match(/\d/g)?.length ?? 0) >= 3

/** Ethiopian mobile numbers: 09XXXXXXXX, 07XXXXXXXX or +2519/+2517 XXXXXXXX. */
export const isEthiopianMobile = (phone: string) => /^(\+251|0)[79]\d{8}$/.test(phone.replace(/[\s-]/g, ''))

/**
 * Derive a taxi code from a plate's last four digits. If another taxi on this
 * device already uses it, a letter is added (TX-0142B) so codes never collide.
 */
export function taxiIdFromPlate(plate: string, taken: Iterable<string> = []): { id: string; code: string } {
  const digits = (plate.match(/\d/g) ?? []).join('').slice(-4).padStart(4, '0')
  const used = new Set(taken)
  for (const suffix of ['', ...'BCDEFGHJKLMNPQRSTUVWXYZ']) {
    const id = `taxi-${digits}${suffix.toLowerCase()}`
    if (!used.has(id)) return { id, code: `TX-${digits}${suffix}` }
  }
  throw new Error('No free taxi code for this plate')
}
