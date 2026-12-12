// Cloudflare Pages front door for https://taxipay-jimma.pages.dev.
// Serves the built app, and passes /api/* to the TaxiPay Worker, which holds
// the Open Payments key. The x-taxipay-origin header tells the Worker which
// public address the passenger is on, so the wallet sends them back here.
const API = 'https://taxipay.sahelyon.com'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      const headers = new Headers(request.headers)
      headers.set('x-taxipay-origin', url.origin)
      const upstream = await fetch(API + url.pathname + url.search, {
        method: request.method,
        headers,
        body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
        redirect: 'manual',
      })
      return new Response(upstream.body, upstream)
    }
    return env.ASSETS.fetch(request)
  },
}
