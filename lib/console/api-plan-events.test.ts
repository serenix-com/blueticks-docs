import { describe, expect, it, vi } from 'vitest';
import type { KeyValueStore } from './attribution';
import { buildSignupAttribution, captureLanding } from './attribution';
import {
  buildParams, cleanToken, COMPLETE_SENT_KEY, locationForLink, markCheckoutOpened, pendingPlan, planParams, refFromSearch, rememberRef,
  sendApiPlanEvent, shouldReportComplete, storedRef,
} from './api-plan-events';

function memory(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
}

describe('tokens and bt_ref', () => {
  it('accepts plain tokens and rejects anything else', () => {
    expect(cleanToken('API_Hero')).toBe('api_hero');
    expect(cleanToken('a b')).toBeUndefined();
    expect(cleanToken('<script>')).toBeUndefined();
    expect(cleanToken('x'.repeat(41))).toBeUndefined();
    expect(cleanToken(null)).toBeUndefined();
  });
  it('reads bt_ref, ignores utm_*', () => {
    expect(refFromSearch('?bt_ref=api_hero&utm_source=google')).toBe('api_hero');
    expect(refFromSearch('?utm_source=google')).toBeUndefined();
  });
  it('keeps the first ref of the tab', () => {
    const s = memory();
    rememberRef('?bt_ref=api_hero', s);
    rememberRef('?bt_ref=api_nav', s);
    expect(storedRef(s)).toBe('api_hero');
  });
  it('survives blocked storage', () => {
    expect(() => rememberRef('?bt_ref=x', null)).not.toThrow();
    expect(storedRef(null)).toBeUndefined();
  });
});

describe('locationForLink', () => {
  it('prefers an explicit location', () => {
    expect(locationForLink({ explicit: 'custom_spot', pathname: '/', inHeader: true, targetPath: '/console/signup' })).toBe('custom_spot');
  });
  it('infers nav, home and content', () => {
    expect(locationForLink({ pathname: '/docs', inHeader: true, targetPath: '/console/signup' })).toBe('docs_nav_signup');
    expect(locationForLink({ pathname: '/', inHeader: false, targetPath: '/console/signup' })).toBe('docs_home_signup');
    expect(locationForLink({ pathname: '/docs/quickstart', inHeader: false, targetPath: '/console/signup' })).toBe('docs_content_signup');
    expect(locationForLink({ pathname: '/console/login', inHeader: false, targetPath: '/console/signup' })).toBe('console_signup');
    expect(locationForLink({ pathname: '/docs', inHeader: false, targetPath: '/console/billing' })).toBe('docs_content_billing');
  });
});

describe('sending', () => {
  it('sends through gtag with the beacon transport', () => {
    const gtag = vi.fn();
    expect(sendApiPlanEvent(gtag, 'api_plan_cta_click', buildParams('docs_home_signup', 'api_hero'))).toBe(true);
    expect(gtag).toHaveBeenCalledWith('event', 'api_plan_cta_click', { location: 'docs_home_signup', ref: 'api_hero', transport_type: 'beacon' });
  });
  it('is silent without gtag (no analytics consent) and never throws', () => {
    expect(sendApiPlanEvent(undefined, 'api_plan_cta_click', {})).toBe(false);
    expect(sendApiPlanEvent(() => { throw new Error('boom'); }, 'api_plan_cta_click', {})).toBe(false);
  });
  it('describes the plan the way the backend names it', () => {
    expect(planParams(3, 'Yearly')).toEqual({ plan: 'API-USD-Yearly-N3', numbers: 3, interval: 'yearly' });
  });
});

describe('checkout complete', () => {
  it('reports once per tab after an open, and carries the plan', () => {
    const s = memory();
    markCheckoutOpened(s, planParams(1, 'Monthly'));
    expect(pendingPlan(s)).toEqual({ plan: 'API-USD-Monthly-N1', numbers: 1, interval: 'monthly' });
    expect(shouldReportComplete(s)).toBe(true);
    expect(shouldReportComplete(s)).toBe(false);
    expect(s.data.get(COMPLETE_SENT_KEY)).toBe('1');
    markCheckoutOpened(s, planParams(10, 'Yearly'));
    expect(shouldReportComplete(s)).toBe(true);
  });
  it('tolerates corrupt stored plans', () => {
    const s = memory();
    s.setItem('bt_api_plan_pending', '[1,2]');
    expect(pendingPlan(s)).toEqual({});
    s.setItem('bt_api_plan_pending', 'nope');
    expect(pendingPlan(s)).toEqual({});
  });
});

describe('bt_ref never reaches signup attribution', () => {
  const NOW = Date.parse('2026-12-04T10:00:00.000Z');
  const NOW_ISO = new Date(NOW).toISOString();
  const attribution = (href: string, session: KeyValueStore, local: KeyValueStore) =>
    buildSignupAttribution({ href, referrer: '', cookieString: '', nowMs: NOW, session, local }).signup_attribution;

  it('a later bt_ref landing leaves the first touch (real utm_*) unchanged', () => {
    const session = memory();
    const local = memory();
    captureLanding({ href: 'https://dev.blueticks.co/docs?utm_source=google&utm_medium=cpc&utm_campaign=api', referrer: '', nowIso: NOW_ISO, session, local });
    const before = attribution('https://dev.blueticks.co/console/signup', session, local);
    captureLanding({ href: 'https://dev.blueticks.co/console/signup?bt_ref=api_hero', referrer: 'https://blueticks.co/api', nowIso: NOW_ISO, session, local });
    rememberRef('?bt_ref=api_hero', session);
    expect(attribution('https://dev.blueticks.co/console/signup?bt_ref=api_hero', session, local)).toEqual(before);
    expect(JSON.stringify(before)).not.toContain('api_hero');
  });

  it('a bt_ref-only landing adds no utm_* and no bt_ref to the payload', () => {
    const session = memory();
    const local = memory();
    captureLanding({ href: 'https://dev.blueticks.co/console/signup?bt_ref=api_hero', referrer: '', nowIso: NOW_ISO, session, local });
    const out = attribution('https://dev.blueticks.co/console/signup?bt_ref=api_hero', session, local);
    expect(JSON.stringify(out)).not.toContain('api_hero');
    expect(JSON.stringify(out)).not.toContain('utm_');
  });
});
