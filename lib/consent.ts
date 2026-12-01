/**
 * Analytics consent for the docs site. Reads the same `bt_consent` cookie that blueticks.co and
 * app.blueticks.co write on `.blueticks.co`, with the same schema and banner version, so a choice
 * made on any of them carries over here.
 *
 * Framework-free and DOM-free on purpose (the callers pass the cookie string), so it is unit-testable.
 * Contract source: blueticks-website `apps/blueticks/src/lib/consent/contract.ts`. A change there
 * (CONSENT_SCHEMA_VERSION or CONSENT_BANNER_VERSION) must be mirrored here.
 *
 * Attribution capture (UTM, landing page, click ids) is NOT gated by this module (op rule 11-24).
 */

export const CONSENT_COOKIE_NAME = 'bt_consent';
export const CONSENT_SCHEMA_VERSION = 1;
export const CONSENT_POLICY_VERSION = '2026-10-21';
export const CONSENT_BANNER_VERSION = '1';
/** Six months, same as blueticks.co. */
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 30 * 6;
export const CONSENT_CHANGE_EVENT = 'bt-consent-change';

export interface ConsentChoices {
  analytics: boolean;
  marketing: boolean;
  functional: true;
}

export interface StoredConsent {
  v: number;
  consentId: string;
  choices: ConsentChoices;
  policyVersion: string;
  bannerVersion: string;
  ts: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The parsed record, or null for anything malformed or from another schema version. */
export function parseStoredConsent(raw: string | null | undefined): StoredConsent | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  const { v, consentId, policyVersion, bannerVersion, ts, choices } = data;
  if (
    v !== CONSENT_SCHEMA_VERSION ||
    typeof consentId !== 'string' ||
    consentId.length === 0 ||
    typeof policyVersion !== 'string' ||
    typeof bannerVersion !== 'string' ||
    typeof ts !== 'string' ||
    !isRecord(choices) ||
    typeof choices.analytics !== 'boolean' ||
    typeof choices.marketing !== 'boolean'
  ) {
    return null;
  }
  return {
    v,
    consentId,
    choices: { analytics: choices.analytics, marketing: choices.marketing, functional: true },
    policyVersion,
    bannerVersion,
    ts,
  };
}

/** A stored choice counts only while the banner version matches; otherwise the visitor is asked again. */
export function isCurrentConsent(stored: StoredConsent | null): stored is StoredConsent {
  return stored !== null && stored.bannerVersion === CONSENT_BANNER_VERSION;
}

function readCookieValue(cookieString: string, name: string): string | null {
  const part = cookieString
    .split(';')
    .map(p => p.trim())
    .find(p => p.startsWith(`${name}=`));
  return part ? part.slice(name.length + 1) : null;
}

/** The visitor's current stored choice from a `document.cookie`-style string, or null (no answer). */
export function readConsentFromCookie(cookieString: string): StoredConsent | null {
  const value = readCookieValue(cookieString, CONSENT_COOKIE_NAME);
  if (value === null) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const stored = parseStoredConsent(decoded);
  return isCurrentConsent(stored) ? stored : null;
}

/**
 * True only after an explicit, current "analytics" grant. Reject, no answer, a stale banner version
 * and a malformed cookie are all false: the docs site has no jurisdiction split, so it is
 * deny-by-default everywhere (blueticks.co's opt-in / unknown-location rule).
 */
export function hasAnalyticsConsent(cookieString: string): boolean {
  return readConsentFromCookie(cookieString)?.choices.analytics === true;
}

export function makeChoices(analytics: boolean, marketing: boolean): ConsentChoices {
  return { analytics, marketing, functional: true };
}

export function buildStoredConsent(input: { consentId: string; choices: ConsentChoices; now: Date }): StoredConsent {
  return {
    v: CONSENT_SCHEMA_VERSION,
    consentId: input.consentId,
    choices: makeChoices(input.choices.analytics, input.choices.marketing),
    policyVersion: CONSENT_POLICY_VERSION,
    bannerVersion: CONSENT_BANNER_VERSION,
    ts: input.now.toISOString(),
  };
}

/** `.blueticks.co` on the shared domain (so the choice carries across hosts); host-only elsewhere. */
export function consentCookieDomain(hostname: string): string | undefined {
  return hostname === 'blueticks.co' || hostname.endsWith('.blueticks.co') ? '.blueticks.co' : undefined;
}

/** Full cookie string for `bt_consent`, same attributes as blueticks.co. */
export function buildConsentCookie(stored: StoredConsent, hostname: string): string {
  const domain = consentCookieDomain(hostname);
  return [
    `${CONSENT_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(stored))}`,
    'Path=/',
    `Max-Age=${CONSENT_MAX_AGE_SECONDS}`,
    'SameSite=Lax',
    'Secure',
    ...(domain ? [`Domain=${domain}`] : []),
  ].join('; ');
}

/** Google Consent Mode v2 values for the given choices. */
export function consentModeUpdate(choices: ConsentChoices): Record<string, 'granted' | 'denied'> {
  const state = (on: boolean): 'granted' | 'denied' => (on ? 'granted' : 'denied');
  return {
    analytics_storage: state(choices.analytics),
    ad_storage: state(choices.marketing),
    ad_user_data: state(choices.marketing),
    ad_personalization: state(choices.marketing),
  };
}

/**
 * GA4 `config` options. `cookie_domain` ties this subdomain to the apex only on a real *.blueticks.co
 * host; on localhost and preview hosts GA4 cannot set that cookie and logs a token error.
 */
export function ga4ConfigFor(hostname: string): { cookie_domain?: string } {
  return hostname.endsWith('.blueticks.co') ? { cookie_domain: '.blueticks.co' } : {};
}
