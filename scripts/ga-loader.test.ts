import { describe, it, expect } from 'vitest';
import { buildStoredConsent, makeChoices } from '../lib/consent';
import { loadGoogleAnalytics, type GaHost } from '../lib/ga-loader';

const cookieFor = (analytics: boolean): string => {
  const stored = buildStoredConsent({ consentId: 'c-1', choices: makeChoices(analytics, analytics), now: new Date('2026-12-01T00:00:00Z') });
  return `bt_consent=${encodeURIComponent(JSON.stringify(stored))}`;
};

const setup = () => {
  const host: GaHost = { location: { hostname: 'docs.blueticks.co' } };
  const scripts: string[] = [];
  const load = (cookie: string) => loadGoogleAnalytics(host, cookie, src => scripts.push(src));
  return { host, scripts, load };
};

describe('loadGoogleAnalytics: window.gtag', () => {
  it('accept: window.gtag is a function that pushes to dataLayer', () => {
    const { host, scripts, load } = setup();
    load(cookieFor(true));

    expect(typeof host.gtag).toBe('function');
    const before = host.dataLayer?.length ?? 0;
    host.gtag?.('event', 'website_signup_completed', { method: 'email' });
    expect(host.dataLayer).toHaveLength(before + 1);
    // gtag.js only processes Arguments objects, not arrays.
    const pushed: unknown = host.dataLayer?.[before];
    expect(Object.prototype.toString.call(pushed)).toBe('[object Arguments]');
    expect(pushed).toMatchObject({ 0: 'event', 1: 'website_signup_completed', 2: { method: 'email' } });
    expect(scripts).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-RCEGPEQEZ5']);
  });

  it.each([
    ['reject', cookieFor(false)],
    ['no answer', ''],
  ])('%s: window.gtag stays undefined and nothing loads', (_state, cookie) => {
    const { host, scripts, load } = setup();
    load(cookie);

    expect(host.gtag).toBeUndefined();
    expect(host.dataLayer).toBeUndefined();
    expect(scripts).toEqual([]);
  });

  it('loads once, even if applied again', () => {
    const { host, scripts, load } = setup();
    load(cookieFor(true));
    const queued = host.dataLayer?.length;
    load(cookieFor(true));

    expect(scripts).toHaveLength(1);
    expect(host.dataLayer?.length).toBe(queued);
  });
});
