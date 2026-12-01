// #51: signup attribution for the developer console, the same payload the web app's email signup sends
// (whatsapp-scheduler `bt-auth/auth-service.ts` signup body, `utils/attributionReader.ts`, `utils/click-cookie.ts`,
// `utils/signup-attribution.ts`; keep them in step). Field names are the ones the backend already accepts:
//   - `signup_attribution`: first-party page context (console landing, referrer origin, utm_*, Meta click pair). Sent
//     under ANY consent state (op rule 11-24), whitelisted again by the backend (users/hooks/signup-attribution.ts).
//   - `attribution`: the website's consent-gated `blueticks_attribution` cookie (.blueticks.co) plus the pre-consent
//     `bt_click` cookie (op decision 2026-11-23, #2360), `meta_ids` and the visitor's `consent` decision.
//   - `analytics_consent`: always an explicit boolean; the backend sends server-side GA4 only on `true`.
// Every function here is pure (cookie string, URL, storage passed in) so the payload is unit-tested.

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
type UtmKey = (typeof UTM_KEYS)[number];
type Utm = Partial<Record<UtmKey, string>>;

const FBCLID_PATTERN = /^[A-Za-z0-9_-]{8,512}$/;
const UTM_PATTERN = /^[\w.\-+: ]{1,100}$/;
const CLICK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const ATTRIBUTION_COOKIE = 'blueticks_attribution';
export const CLICK_COOKIE = 'bt_click';
export const CONSENT_COOKIE = 'bt_consent';
export const SIGNUP_LANDING_KEY = 'bt_signup_landing';
export const META_CLICK_KEY = 'bt_meta_click';
/** Banner contract (blueticks-website `lib/consent/contract.ts`): a stored choice counts only for this schema + banner. */
const CONSENT_SCHEMA_VERSION = 1;
const CONSENT_BANNER_VERSION = '1';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function strField(record: Record<string, unknown>, key: string): string | undefined {
  const v = record[key];
  return typeof v === 'string' ? v : undefined;
}
function stringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/** Raw (still percent-encoded) value of a cookie, or undefined. */
export function readCookie(cookieString: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = cookieString.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match && match[1] ? match[1] : undefined;
}
function readJsonCookie(cookieString: string, name: string): unknown {
  const raw = readCookie(cookieString, name);
  if (!raw) return undefined;
  try { return JSON.parse(decodeURIComponent(raw)); } catch { return undefined; }
}

// ---------------------------------------------------------------------------------------------------------------
// Consent (read-only: the banner lives on blueticks.co and writes `bt_consent` on .blueticks.co)
// ---------------------------------------------------------------------------------------------------------------

/** Wire shape of `attribution.consent` (backend users/hooks/capture-marketing-consent.ts validates it again). */
export interface SignupConsent {
  marketing: boolean;
  basis: 'explicit';
  region: string;
  at: string;
  source: 'web';
  consentId: string;
}

export interface ConsentState {
  analytics: boolean;
  marketing: boolean;
  /** Present only for a current banner choice; absent = no decision, so the backend derives its own IP default. */
  consent?: SignupConsent;
}

/**
 * The visitor's consent as seen from a console host. `bt_geo` (the jurisdiction cookie) is host-only on blueticks.co,
 * so the console cannot apply the opt-out-region default: without a current banner choice everything stays denied
 * (fail closed, same as the web app for an unknown location). Region is then 'XX', as the web app sends it.
 */
export function readConsent(cookieString: string): ConsentState {
  const c = readJsonCookie(cookieString, CONSENT_COOKIE);
  if (!isRecord(c) || c.v !== CONSENT_SCHEMA_VERSION || c.bannerVersion !== CONSENT_BANNER_VERSION) return { analytics: false, marketing: false };
  const choices = isRecord(c.choices) ? c.choices : null;
  const consentId = strField(c, 'consentId');
  const ts = strField(c, 'ts');
  if (!choices || typeof choices.analytics !== 'boolean' || typeof choices.marketing !== 'boolean' || !consentId || !ts || typeof c.policyVersion !== 'string') {
    return { analytics: false, marketing: false };
  }
  return {
    analytics: choices.analytics,
    marketing: choices.marketing,
    consent: { marketing: choices.marketing, basis: 'explicit', region: 'XX', at: ts, source: 'web', consentId },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Meta ids and the pre-consent click cookie
// ---------------------------------------------------------------------------------------------------------------

export interface MetaBrowserIds { fbp?: string; fbc?: string }

const META_VALUE_FORMATS: Record<keyof MetaBrowserIds, RegExp> = {
  fbp: /^fb\.\d\.\d{10,13}\.\d{4,20}$/,
  fbc: /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_-]{8,512}$/,
};

/** `_fbp` / `_fbc` from the cookie string, shape-checked like the backend. */
export function readMetaBrowserIds(cookieString: string): MetaBrowserIds {
  const ids: MetaBrowserIds = {};
  for (const key of ['fbp', 'fbc'] as const) {
    const raw = readCookie(cookieString, `_${key}`);
    if (!raw) continue;
    try {
      const value = decodeURIComponent(raw);
      if (META_VALUE_FORMATS[key].test(value)) ids[key] = value;
    } catch { /* malformed percent sequence */ }
  }
  return ids;
}

export interface ClickCookie extends Utm { fbclid?: string; fbclid_at?: string }

/** The website's `bt_click` (Meta click pair + utm_*), validated and unexpired, or undefined. */
export function readClickCookie(cookieString: string, nowMs: number): ClickCookie | undefined {
  const raw = readJsonCookie(cookieString, CLICK_COOKIE);
  if (!isRecord(raw)) return undefined;
  const out: ClickCookie = {};
  const fbclid = strField(raw, 'fbclid');
  const at = strField(raw, 'fbclid_at');
  if (fbclid && FBCLID_PATTERN.test(fbclid) && at) {
    const age = nowMs - Date.parse(at);
    if (age >= 0 && age <= CLICK_TTL_MS) { out.fbclid = fbclid; out.fbclid_at = at; }
  }
  for (const key of UTM_KEYS) {
    const v = strField(raw, key);
    if (v && UTM_PATTERN.test(v)) out[key] = v;
  }
  return out.fbclid || out.utm_source ? out : undefined;
}

/** Meta's `_fbc` shape built from the click: `fb.1.<click time ms>.<fbclid>`. */
export function fbcFromClick(click: ClickCookie): string | undefined {
  if (!click.fbclid || !click.fbclid_at) return undefined;
  const ms = Date.parse(click.fbclid_at);
  return Number.isNaN(ms) ? undefined : `fb.1.${ms}.${click.fbclid}`;
}

// ---------------------------------------------------------------------------------------------------------------
// `attribution` (the multi-touch payload)
// ---------------------------------------------------------------------------------------------------------------

export interface ConversionIds { gclids: string[]; fbclids: string[]; msclkids: string[]; ttclids: string[] }

/** The website cookie is passed through as written (fields this file does not know stay intact). */
export interface AttributionPayload {
  first_touch: Record<string, unknown>;
  conversion_ids: ConversionIds;
  ga_client_id?: string | null;
  meta_ids?: MetaBrowserIds;
  consent?: SignupConsent;
  analytics_consent?: boolean;
  last_updated: string;
  [extra: string]: unknown;
}

function conversionIds(v: unknown): ConversionIds {
  const r = isRecord(v) ? v : {};
  return { gclids: stringArray(r.gclids), fbclids: stringArray(r.fbclids), msclkids: stringArray(r.msclkids), ttclids: stringArray(r.ttclids) };
}

/** `blueticks_attribution` (new multi-touch format, or the legacy flat one converted), or null. */
export function readAttributionCookie(cookieString: string, nowIso: string): AttributionPayload | null {
  const data = readJsonCookie(cookieString, ATTRIBUTION_COOKIE);
  if (!isRecord(data)) return null;
  if (isRecord(data.first_touch) && isRecord(data.conversion_ids)) {
    return { ...data, first_touch: data.first_touch, conversion_ids: conversionIds(data.conversion_ids), last_updated: strField(data, 'last_updated') ?? nowIso };
  }
  const one = (key: string): string[] => { const v = strField(data, key); return v ? [v] : []; };
  return {
    first_touch: {
      utm_source: data.utm_source ?? null,
      utm_medium: data.utm_medium ?? null,
      utm_campaign: data.utm_campaign ?? null,
      utm_content: data.utm_content ?? null,
      utm_term: data.utm_term ?? null,
      landing_page: data.landing_page ?? null,
      timestamp: strField(data, 'timestamp') ?? nowIso,
      page_url: data.page_url,
      referrer: data.referrer,
    },
    conversion_ids: { gclids: one('gclid'), fbclids: one('fbclid'), msclkids: one('msclkid'), ttclids: one('ttclid') },
    ga_client_id: strField(data, 'ga_client_id') ?? null,
    last_updated: nowIso,
  };
}

/**
 * web app `withPreConsentClick`: adds the `bt_click` ad click (built into a payload when none is stored). utm_* only
 * when the payload has no source; the fbclid joins conversion_ids; `meta_ids.fbc` is derived when no real `_fbc` exists.
 */
export function withPreConsentClick(attribution: AttributionPayload | null, click: ClickCookie | undefined, nowIso: string): AttributionPayload | null {
  if (!click) return attribution;
  const base: AttributionPayload = attribution ?? {
    first_touch: { timestamp: click.fbclid_at ?? nowIso, page_url: '', referrer: '' },
    conversion_ids: { gclids: [], fbclids: [], msclkids: [], ttclids: [] },
    last_updated: nowIso,
  };
  const firstTouch: Record<string, unknown> = { ...base.first_touch };
  if (!firstTouch.utm_source) {
    for (const key of UTM_KEYS) {
      const v = click[key];
      if (v) firstTouch[key] = v;
    }
  }
  const fbclids = click.fbclid && !base.conversion_ids.fbclids.includes(click.fbclid)
    ? [...base.conversion_ids.fbclids, click.fbclid]
    : base.conversion_ids.fbclids;
  const fbc = base.meta_ids?.fbc ?? fbcFromClick(click);
  return { ...base, first_touch: firstTouch, conversion_ids: { ...base.conversion_ids, fbclids }, ...(fbc ? { meta_ids: { ...base.meta_ids, fbc } } : {}) };
}

/** GA4 client id from `_ga` (`GA1.1.<id>.<ts>` → `<id>.<ts>`), or null. */
export function readGaClientId(cookieString: string): string | null {
  const raw = readCookie(cookieString, '_ga');
  if (!raw) return null;
  const parts = raw.split('.');
  return parts.length >= 4 ? `${parts[2]}.${parts[3]}` : null;
}

/**
 * web app `withSignupSignals`: the consent decision, `analytics_consent`, and `meta_ids` (`_fbp`/`_fbc`) only with
 * marketing consent; the GA client id fills in only with analytics consent (the console's gtag is not consent-gated).
 */
export function withSignupSignals(attribution: AttributionPayload, consent: ConsentState, cookieString: string): AttributionPayload {
  const out: AttributionPayload = { ...attribution, analytics_consent: consent.analytics, ...(consent.consent ? { consent: consent.consent } : {}) };
  if (consent.analytics && !out.ga_client_id) {
    const ga = readGaClientId(cookieString);
    if (ga) out.ga_client_id = ga;
  }
  const ids = readMetaBrowserIds(cookieString);
  if (!consent.marketing || !(ids.fbp || ids.fbc)) return out;
  // A real pixel `_fbc` wins over a click-derived one.
  return { ...out, meta_ids: { ...out.meta_ids, ...ids } };
}

// ---------------------------------------------------------------------------------------------------------------
// `signup_attribution` (first-party, consent-independent)
// ---------------------------------------------------------------------------------------------------------------

export type SignupAttribution = { landing_page: string; referrer?: string; fbclid?: string; fbclid_at?: string } & Utm;

const isOwnHost = (host: string): boolean => host === 'blueticks.co' || host.endsWith('.blueticks.co');
const bareHost = (host: string): string => host.replace(/^www\./, '');

/** The page context of `href`: origin + path (never the query), external referrer origin, utm_*, Meta click pair. */
export function touchFor(href: string, referrer: string, nowIso: string): SignupAttribution | undefined {
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    const touch: SignupAttribution = { landing_page: `${url.origin}${url.pathname}` };
    try {
      const ref = referrer ? new URL(referrer) : null;
      if (ref && (ref.protocol === 'https:' || ref.protocol === 'http:') && bareHost(ref.hostname) !== bareHost(url.hostname) && !isOwnHost(ref.hostname)) {
        touch.referrer = ref.origin;
      }
    } catch { /* unparsable referrer */ }
    for (const key of UTM_KEYS) {
      const v = url.searchParams.get(key);
      if (v) touch[key] = v.slice(0, 100);
    }
    const fbclid = url.searchParams.get('fbclid');
    if (fbclid && FBCLID_PATTERN.test(fbclid)) { touch.fbclid = fbclid; touch.fbclid_at = nowIso; }
    return touch;
  } catch {
    return undefined;
  }
}

/** The storage this module needs (a `Storage` satisfies it). */
export interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

interface MetaClick { fbclid: string; fbclid_at: string }
function toMetaClick(v: unknown): MetaClick | undefined {
  if (!isRecord(v)) return undefined;
  const fbclid = strField(v, 'fbclid');
  const at = strField(v, 'fbclid_at');
  if (!fbclid || !FBCLID_PATTERN.test(fbclid) || !at || Number.isNaN(Date.parse(at))) return undefined;
  return { fbclid, fbclid_at: at };
}
function isNewer(candidateAt: string, currentAt: string | undefined): boolean {
  const candidate = Date.parse(candidateAt);
  if (Number.isNaN(candidate)) return false;
  const current = currentAt === undefined ? Number.NaN : Date.parse(currentAt);
  return Number.isNaN(current) || candidate > current;
}

/**
 * Record the first page of this tab session (sessionStorage, first page wins; a NEW ad click later in the tab replaces
 * the click pair) and keep the Meta click 7 days in localStorage. Call on every page. Never throws.
 */
export function captureLanding(input: { href: string; referrer: string; nowIso: string; session: KeyValueStore | null; local: KeyValueStore | null }): void {
  const touch = touchFor(input.href, input.referrer, input.nowIso);
  const click = toMetaClick(touch);
  if (click) { try { input.local?.setItem(META_CLICK_KEY, JSON.stringify(click)); } catch { /* blocked */ } }
  try {
    const session = input.session;
    if (!session || !touch) return;
    const stored = session.getItem(SIGNUP_LANDING_KEY);
    if (!stored) { session.setItem(SIGNUP_LANDING_KEY, JSON.stringify(touch)); return; }
    if (!touch.fbclid) return;
    const parsed: unknown = JSON.parse(stored);
    if (isRecord(parsed) && parsed.fbclid !== touch.fbclid) {
      session.setItem(SIGNUP_LANDING_KEY, JSON.stringify({ ...parsed, fbclid: touch.fbclid, fbclid_at: touch.fbclid_at }));
    }
  } catch { /* storage blocked: the current page is used at signup */ }
}

function storedLanding(session: KeyValueStore | null): SignupAttribution | undefined {
  try {
    const raw = session?.getItem(SIGNUP_LANDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : undefined;
    if (!isRecord(parsed)) return undefined;
    const landing = strField(parsed, 'landing_page');
    if (!landing) return undefined;
    const out: SignupAttribution = { landing_page: landing };
    for (const key of ['referrer', 'fbclid', 'fbclid_at', ...UTM_KEYS] as const) {
      const v = strField(parsed, key);
      if (v) out[key] = v;
    }
    return out;
  } catch {
    return undefined;
  }
}

function storedMetaClick(local: KeyValueStore | null, nowMs: number): MetaClick | undefined {
  try {
    const raw = local?.getItem(META_CLICK_KEY);
    const click = raw ? toMetaClick(JSON.parse(raw)) : undefined;
    const age = click ? nowMs - Date.parse(click.fbclid_at) : Number.NaN;
    return click && age >= 0 && age <= CLICK_TTL_MS ? click : undefined;
  } catch {
    return undefined;
  }
}

/** Last click wins across the tab's landing, the 7-day local click and the website's `bt_click`; utm_* fill from it when absent. */
function withClicks(base: SignupAttribution, candidates: readonly (ClickCookie | MetaClick | undefined)[], cookieClick: ClickCookie | undefined): SignupAttribution {
  const out: SignupAttribution = { ...base };
  for (const c of candidates) {
    if (c?.fbclid && c.fbclid_at && isNewer(c.fbclid_at, out.fbclid_at)) { out.fbclid = c.fbclid; out.fbclid_at = c.fbclid_at; }
  }
  if (cookieClick && !out.utm_source) {
    for (const key of UTM_KEYS) {
      const v = cookieClick[key];
      if (v) out[key] = v;
    }
  }
  return out;
}

/** `{ signup_attribution }` for the register body: the tab's first landing (or the current page) plus the newest click. */
export function signupAttributionField(input: { href: string; referrer: string; cookieString: string; nowMs: number; session: KeyValueStore | null; local: KeyValueStore | null }): { signup_attribution?: SignupAttribution } {
  const nowIso = new Date(input.nowMs).toISOString();
  const base = storedLanding(input.session) ?? touchFor(input.href, input.referrer, nowIso);
  if (!base) return {};
  const cookieClick = readClickCookie(input.cookieString, input.nowMs);
  return { signup_attribution: withClicks(base, [storedMetaClick(input.local, input.nowMs), cookieClick], cookieClick) };
}

// ---------------------------------------------------------------------------------------------------------------
// The register body
// ---------------------------------------------------------------------------------------------------------------

export interface SignupAttributionBody {
  attribution?: AttributionPayload;
  signup_attribution?: SignupAttribution;
  analytics_consent: boolean;
}

/** Everything the console adds to `POST /users {cmd:'register'}`, mirroring the web app's signup body. */
export function buildSignupAttribution(input: { href: string; referrer: string; cookieString: string; nowMs: number; session: KeyValueStore | null; local: KeyValueStore | null }): SignupAttributionBody {
  const nowIso = new Date(input.nowMs).toISOString();
  const consent = readConsent(input.cookieString);
  const stored = readAttributionCookie(input.cookieString, nowIso);
  const withClick = withPreConsentClick(stored, readClickCookie(input.cookieString, input.nowMs), nowIso);
  return {
    ...(withClick ? { attribution: withSignupSignals(withClick, consent, input.cookieString) } : {}),
    ...signupAttributionField(input),
    analytics_consent: consent.analytics,
  };
}
