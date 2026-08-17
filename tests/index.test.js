import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { tiktok as server } from '../src/index.js'
import { tiktok as client } from '../src/client.js'
import { signals } from '../src/spec.js'

describe('tiktok server (Events API)', () => {
  it('is eligible only with creds', () => {
    expect(server({}).eligible).toBe(false)
    expect(server({ pixelCode: 'C', accessToken: 'T' }).eligible).toBe(true)
  })

  it('maps the canonical event + user into the Events API body', async () => {
    let body
    globalThis.fetch = async (_url, opts) => { body = JSON.parse(opts.body); return { ok: true, json: async () => ({ code: 0 }) } }
    const res = await server({ pixelCode: 'C', accessToken: 'T' }).sendEvent(
      { standard: 'purchase', event_id: 'e1', ts: '2026-06-18T00:00:00Z', value: 9, currency: 'USD', content_ids: ['s'] },
      { email_sha256: 'H', signals: { ttp: 'ttpX' }, ip: '1.1.1.1', user_agent: 'UA' })
    expect(res.status).toBe('accepted')
    expect(body.event_source_id).toBe('C')
    expect(body.data[0].event).toBe('CompletePayment')
    expect(body.data[0].user).toMatchObject({ email: 'H', ttp: 'ttpX', ip: '1.1.1.1' })
    expect(body.data[0].properties).toMatchObject({ value: 9, currency: 'USD', content_id: 's' })
  })

  it('falls back to the raw canonical name for find_location — TikTok has no matching standard event', async () => {
    let body
    globalThis.fetch = async (_url, opts) => { body = JSON.parse(opts.body); return { ok: true, json: async () => ({ code: 0 }) } }
    await server({ pixelCode: 'C', accessToken: 'T' }).sendEvent(
      { standard: 'find_location', event_id: 'e2', ts: '2026-06-18T00:00:00Z' },
      {})
    expect(body.data[0].event).toBe('find_location')
  })

  it('rejects on a non-zero code', async () => {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ code: 40000, message: 'bad' }) })
    const res = await server({ pixelCode: 'C', accessToken: 'T' }).sendEvent({ standard: 'lead', event_id: 'e2' }, {})
    expect(res.status).toBe('rejected')
  })
})

describe('tiktok client (pixel)', () => {
  beforeEach(() => { window.ttq = { track: vi.fn(), identify: vi.fn() } })
  afterEach(() => { delete window.ttq })

  it('fires ttq.track with the mapped payload + shared event_id', () => {
    client().fire('standard', 'add_to_cart', { value: 3, currency: 'USD', content_ids: ['x'] }, 'E1')
    expect(window.ttq.track).toHaveBeenCalledWith('AddToCart',
      expect.objectContaining({ value: 3, currency: 'USD' }), { event_id: 'E1' })
  })

  it('collects _ttp', () => {
    document.cookie = '_ttp=ttp-collect'
    expect(client().collect().ttp).toBe('ttp-collect')
  })

  it('identify() calls ttq.identify with mapped fields, plain text (ttq hashes client-side)', () => {
    client().identify([
      { type: 'email', name: 'email', value: 'a@x.com' },
      { type: 'phone', name: 'phone', value: '+15551234567' },
    ])
    expect(window.ttq.identify).toHaveBeenCalledWith({ email: 'a@x.com', phone_number: '+15551234567' })
  })

  it('identify() is a no-op when no claim matches a known field', () => {
    client().identify([{ type: 'city', name: 'city', value: 'Sofia' }])
    expect(window.ttq.identify).not.toHaveBeenCalled()
  })

  it('identify() handles an empty/missing claims array', () => {
    client().identify([])
    client().identify(undefined)
    expect(window.ttq.identify).not.toHaveBeenCalled()
  })
})

describe('tiktok client — click id', () => {
  const store = {}
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k]
    window.localStorage = {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v) },
      removeItem: k => { delete store[k] },
    }
    window.ttq = { track: vi.fn(), identify: vi.fn() }
  })

  it('keeps ttclid past the landing page', () => {
    window.location = { search: '?ttclid=T1' }
    expect(client().collect().ttclid).toBe('T1')
    window.location = { search: '' }
    expect(client().collect().ttclid).toBe('T1')
  })

  it('declares ttclid as a click id, but the _ttp cookie is not one', () => {
    expect(signals.find(s => s.name === 'ttclid')?.clickId).toBe(true)
    expect(signals.find(s => s.key === 'ttp')?.clickId).toBeUndefined()
  })
})
