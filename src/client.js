// TikTok — client pixel (window.ttq, loaded + init'd externally). tiktok().
// Shares the event_id with the server Events API hit for dedup.

import { cookie, stickyParam, removeUndefined, toItems } from 'whitebox-pro-adnetworks/browser'
import { name, events, signals } from './spec.js'

function map(p) {
  const items = toItems(p)
  return removeUndefined({
    value: p.value,
    currency: p.currency,
    contents: items?.map(i => removeUndefined({
      content_id: String(i.id), quantity: i.quantity, price: i.price, content_type: 'product',
    })),
    query: p.search_string,
  })
}

function findClaim(claims, type) {
  return claims?.find(c => c.type === type)?.value
}

export function tiktok() {
  return {
    name,
    signals,
    present: () => typeof window !== 'undefined' && window.ttq && typeof window.ttq.track === 'function',
    collect: () => removeUndefined({ ttclid: stickyParam('ttclid'), ttp: cookie('_ttp') }),
    fire(kind, event, payload, eventId) {
      window.ttq.track(kind === 'custom' ? event : (events[event] || event), map(payload), { event_id: eventId })
    },
    // Advanced Matching: ttq.identify(…) improves the BROWSER pixel's own
    // match quality (separate from server Events API's hashed user info).
    // Plain text in — ttq hashes client-side before sending.
    identify(claims) {
      const userData = removeUndefined({
        email: findClaim(claims, 'email'),
        phone_number: findClaim(claims, 'phone'),
      })
      if (Object.keys(userData).length === 0) return
      window.ttq.identify(userData)
    },
  }
}
