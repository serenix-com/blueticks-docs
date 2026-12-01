import { describe, expect, it } from 'vitest';
import { buildSignupAttribution, captureLanding, readConsent, type KeyValueStore } from './attribution';

const NOW = Date.parse('2026-12-01T10:00:00.000Z');
const NOW_ISO = new Date(NOW).toISOString();
const FBCLID = 'IwAR0abcdefgh123';

function mem(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
}
const cookie = (name: string, value: unknown): string => `${name}=${encodeURIComponent(typeof value === 'string' ? value : JSON.stringify(value))}`;
const consentCookie = (analytics: boolean, marketing: boolean): string => cookie('bt_consent', {
  v: 1, consentId: '7b1f7d2c-1c1a-4b7e-9a65-3f0f2a9a0c11', choices: { analytics, marketing, functional: true },
  policyVersion: '2026-10-21', bannerVersion: '1', ts: '2026-11-30T09:00:00.000Z',
});
const pixel = '_fbp=fb.1.1764400000000.1234567890; _fbc=fb.1.1764400000000.IwARpixelclick99';

function body(href: string, cookieString: string, session = mem(), local = mem(), referrer = '') {
  return buildSignupAttribution({ href, referrer, cookieString, nowMs: NOW, session, local });
}

describe('console signup attribution (#51)', () => {
  it('sends landing, utm and the fbclid with NO consent, with analytics_consent false and no meta_ids', () => {
    const session = mem();
    const local = mem();
    captureLanding({ href: `https://dev.blueticks.co/docs/quickstart?utm_source=google&utm_medium=cpc&utm_campaign=api&fbclid=${FBCLID}&secret=x`, referrer: 'https://www.google.com/search?q=x', nowIso: NOW_ISO, session, local });
    const out = body('https://dev.blueticks.co/console/signup', pixel, session, local);
    expect(out.analytics_consent).toBe(false);
    expect(out.signup_attribution).toEqual({
      landing_page: 'https://dev.blueticks.co/docs/quickstart',
      referrer: 'https://www.google.com',
      utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'api',
      fbclid: FBCLID, fbclid_at: NOW_ISO,
    });
    // No website cookie and no bt_click: no multi-touch payload, so no Meta pixel ids travel without consent.
    expect(out.attribution).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain('fb.1.1764400000000.1234567890');
  });

  it('falls back to the current page when nothing was captured, and drops the query string', () => {
    const out = body('https://dev.blueticks.co/console/signup?utm_source=newsletter&token=abc', '');
    expect(out.signup_attribution).toEqual({ landing_page: 'https://dev.blueticks.co/console/signup', utm_source: 'newsletter' });
  });

  it('keeps the first landing of the tab but lets a newer ad click replace the click pair', () => {
    const session = mem();
    captureLanding({ href: 'https://dev.blueticks.co/?utm_source=twitter', referrer: '', nowIso: '2026-12-01T08:00:00.000Z', session, local: mem() });
    captureLanding({ href: `https://dev.blueticks.co/console/signup?utm_source=other&fbclid=${FBCLID}`, referrer: '', nowIso: NOW_ISO, session, local: mem() });
    const out = body('https://dev.blueticks.co/console/signup', '', session);
    expect(out.signup_attribution).toMatchObject({ landing_page: 'https://dev.blueticks.co/', utm_source: 'twitter', fbclid: FBCLID });
  });

  it('reads the website bt_click cookie before consent: utm when the landing has none, fbclid, and a click-derived fbc', () => {
    const click = cookie('bt_click', { fbclid: FBCLID, fbclid_at: '2026-11-30T10:00:00.000Z', utm_source: 'facebook', utm_medium: 'paid' });
    const out = body('https://dev.blueticks.co/console/signup', `${click}; ${pixel}`);
    expect(out.signup_attribution).toMatchObject({ utm_source: 'facebook', utm_medium: 'paid', fbclid: FBCLID, fbclid_at: '2026-11-30T10:00:00.000Z' });
    expect(out.attribution?.conversion_ids.fbclids).toEqual([FBCLID]);
    expect(out.attribution?.first_touch).toMatchObject({ utm_source: 'facebook' });
    // Only the click-id-derived fbc (op decision #2360), never the pixel's _fbp without marketing consent.
    expect(out.attribution?.meta_ids).toEqual({ fbc: `fb.1.${Date.parse('2026-11-30T10:00:00.000Z')}.${FBCLID}` });
    expect(out.attribution?.analytics_consent).toBe(false);
    expect(out.attribution?.consent).toBeUndefined();
  });

  it('ignores an expired bt_click', () => {
    const click = cookie('bt_click', { fbclid: FBCLID, fbclid_at: '2026-11-20T10:00:00.000Z' });
    const out = body('https://dev.blueticks.co/console/signup', click);
    expect(out.attribution).toBeUndefined();
    expect(out.signup_attribution?.fbclid).toBeUndefined();
  });

  it('passes the website attribution cookie through and adds consent, meta ids and the GA id when granted', () => {
    const site = cookie('blueticks_attribution', {
      first_touch: { utm_source: 'google', utm_medium: 'cpc', landing_page: 'https://blueticks.co/api', timestamp: '2026-11-29T10:00:00.000Z', homepage_version: 'v7' },
      conversion_ids: { gclids: ['Cj0gclid'], fbclids: [], msclkids: [], ttclids: [] },
      last_updated: '2026-11-29T10:00:00.000Z',
    });
    const out = body('https://dev.blueticks.co/console/signup', `${site}; ${consentCookie(true, true)}; ${pixel}; _ga=GA1.1.111222333.1764400000`);
    expect(out.analytics_consent).toBe(true);
    expect(out.attribution).toMatchObject({
      first_touch: { utm_source: 'google', landing_page: 'https://blueticks.co/api', homepage_version: 'v7' },
      conversion_ids: { gclids: ['Cj0gclid'] },
      ga_client_id: '111222333.1764400000',
      analytics_consent: true,
      meta_ids: { fbp: 'fb.1.1764400000000.1234567890', fbc: 'fb.1.1764400000000.IwARpixelclick99' },
      consent: { marketing: true, basis: 'explicit', region: 'XX', source: 'web', consentId: '7b1f7d2c-1c1a-4b7e-9a65-3f0f2a9a0c11', at: '2026-11-30T09:00:00.000Z' },
    });
  });

  it('a banner rejection still sends the attribution, as an explicit denial, without pixel ids or GA id', () => {
    const site = cookie('blueticks_attribution', { first_touch: { utm_source: 'bing' }, conversion_ids: { gclids: [] }, last_updated: NOW_ISO });
    const out = body('https://dev.blueticks.co/console/signup', `${site}; ${consentCookie(false, false)}; ${pixel}; _ga=GA1.1.1.2`);
    expect(out.analytics_consent).toBe(false);
    expect(out.attribution?.first_touch).toMatchObject({ utm_source: 'bing' });
    expect(out.attribution?.meta_ids).toBeUndefined();
    expect(out.attribution?.ga_client_id).toBeUndefined();
    expect(out.attribution?.consent).toMatchObject({ marketing: false, basis: 'explicit' });
  });

  it('converts the legacy flat cookie format', () => {
    const legacy = cookie('blueticks_attribution', { utm_source: 'old', gclid: 'Cj0legacy', ga_client_id: '1.2', timestamp: '2026-10-01T00:00:00.000Z', page_url: 'https://blueticks.co/', referrer: '' });
    const out = body('https://dev.blueticks.co/console/signup', legacy);
    expect(out.attribution).toMatchObject({ first_touch: { utm_source: 'old' }, conversion_ids: { gclids: ['Cj0legacy'], fbclids: [] }, ga_client_id: '1.2' });
  });

  it('treats a stale banner version or a malformed consent cookie as no consent', () => {
    expect(readConsent(cookie('bt_consent', { v: 1, consentId: 'x', choices: { analytics: true, marketing: true }, policyVersion: 'p', bannerVersion: '0', ts: NOW_ISO }))).toEqual({ analytics: false, marketing: false });
    expect(readConsent('bt_consent=%7Bbroken')).toEqual({ analytics: false, marketing: false });
    expect(readConsent('')).toEqual({ analytics: false, marketing: false });
  });

  it('survives blocked storage', () => {
    const blocked: KeyValueStore = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }, removeItem: () => { throw new Error('denied'); } };
    expect(() => captureLanding({ href: `https://dev.blueticks.co/?fbclid=${FBCLID}`, referrer: '', nowIso: NOW_ISO, session: blocked, local: blocked })).not.toThrow();
    const out = buildSignupAttribution({ href: 'https://dev.blueticks.co/console/signup?utm_source=x', referrer: '', cookieString: '', nowMs: NOW, session: blocked, local: blocked });
    expect(out.signup_attribution).toEqual({ landing_page: 'https://dev.blueticks.co/console/signup', utm_source: 'x' });
  });
});
