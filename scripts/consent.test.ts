import { describe, it, expect } from 'vitest';
import {
  CONSENT_BANNER_VERSION,
  buildConsentCookie,
  buildStoredConsent,
  consentCookieDomain,
  consentModeUpdate,
  ga4ConfigFor,
  hasAnalyticsConsent,
  makeChoices,
  readConsentFromCookie,
} from '../lib/consent';

const cookieFor = (analytics: boolean, marketing: boolean, over: Record<string, unknown> = {}): string => {
  const stored = { ...buildStoredConsent({ consentId: 'c-1', choices: makeChoices(analytics, marketing), now: new Date('2026-12-01T00:00:00Z') }), ...over };
  return `bt_consent=${encodeURIComponent(JSON.stringify(stored))}`;
};

describe('hasAnalyticsConsent: the gtag gate', () => {
  it('accept: analytics granted', () => {
    expect(hasAnalyticsConsent(cookieFor(true, true))).toBe(true);
  });

  it('reject: analytics denied', () => {
    expect(hasAnalyticsConsent(cookieFor(false, false))).toBe(false);
  });

  it('no answer: denied (no cookie, empty string, unrelated cookies)', () => {
    expect(hasAnalyticsConsent('')).toBe(false);
    expect(hasAnalyticsConsent('theme=dark; foo=bar')).toBe(false);
  });

  it('analytics-only custom choice is granted; marketing-only is not', () => {
    expect(hasAnalyticsConsent(cookieFor(true, false))).toBe(true);
    expect(hasAnalyticsConsent(cookieFor(false, true))).toBe(false);
  });

  it('finds the cookie among others', () => {
    expect(hasAnalyticsConsent(`a=1; ${cookieFor(true, true)}; b=2`)).toBe(true);
  });

  it('denies a stale banner version, another schema version and malformed values', () => {
    expect(hasAnalyticsConsent(cookieFor(true, true, { bannerVersion: `${CONSENT_BANNER_VERSION}0` }))).toBe(false);
    expect(hasAnalyticsConsent(cookieFor(true, true, { v: 2 }))).toBe(false);
    expect(hasAnalyticsConsent('bt_consent=%E0%A4%A')).toBe(false);
    expect(hasAnalyticsConsent('bt_consent=not-json')).toBe(false);
    expect(hasAnalyticsConsent(`bt_consent=${encodeURIComponent('{"v":1,"choices":{"analytics":"yes"}}')}`)).toBe(false);
  });
});

describe('readConsentFromCookie', () => {
  it('returns null with no answer and the record with one', () => {
    expect(readConsentFromCookie('')).toBeNull();
    expect(readConsentFromCookie(cookieFor(true, false))?.choices).toEqual({ analytics: true, marketing: false, functional: true });
  });
});

describe('cookie writing shares the .blueticks.co cookie', () => {
  const stored = buildStoredConsent({ consentId: 'c-1', choices: makeChoices(true, true), now: new Date('2026-12-01T00:00:00Z') });

  it('uses the shared domain on blueticks.co hosts only', () => {
    expect(consentCookieDomain('docs.blueticks.co')).toBe('.blueticks.co');
    expect(consentCookieDomain('blueticks.co')).toBe('.blueticks.co');
    expect(consentCookieDomain('localhost')).toBeUndefined();
    expect(consentCookieDomain('evilblueticks.co')).toBeUndefined();
    expect(buildConsentCookie(stored, 'docs.blueticks.co')).toContain('Domain=.blueticks.co');
    expect(buildConsentCookie(stored, 'localhost')).not.toContain('Domain=');
  });

  it('round-trips through the reader', () => {
    const header = buildConsentCookie(stored, 'docs.blueticks.co').split(';')[0] ?? '';
    expect(hasAnalyticsConsent(header)).toBe(true);
  });
});

describe('consent mode + GA4 config', () => {
  it('maps choices to Consent Mode v2', () => {
    expect(consentModeUpdate(makeChoices(true, false))).toEqual({
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  });

  it('sets cookie_domain only on *.blueticks.co', () => {
    expect(ga4ConfigFor('docs.blueticks.co')).toEqual({ cookie_domain: '.blueticks.co' });
    expect(ga4ConfigFor('localhost')).toEqual({});
  });
});
