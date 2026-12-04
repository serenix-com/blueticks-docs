// #916: GA4 measurement for the API plan funnel on dev.blueticks.co. Three events, all named api_plan_*:
//   api_plan_cta_click        a click on a Get-API-key / plan button (params: location, plan?, ref?)
//   api_plan_checkout_open    the Continue-to-checkout button resolved a Chargebee link (plan, numbers, interval)
//   api_plan_checkout_complete the console billing page was opened with ?purchaseSuccess (soft signal, see below)
// GA4 loads here only after an analytics grant (lib/ga-loader.ts), so `window.gtag` is the consent gate: no gtag, no event.
// `bt_ref` is a NON-utm tag on links into the console. utm_* would replace the visitor's real campaign in
// `signup_attribution` (captureLanding stores the tab's first URL), so the origin travels as an event param instead.
import type { KeyValueStore } from './attribution';

export type ApiPlanEventName = 'api_plan_cta_click' | 'api_plan_checkout_open' | 'api_plan_checkout_complete';
export type ApiPlanParams = Record<string, string | number | boolean>;
export type GtagLike = (...args: unknown[]) => void;

export const REF_PARAM = 'bt_ref';
export const REF_KEY = 'bt_api_ref';
export const PENDING_PLAN_KEY = 'bt_api_plan_pending';
export const COMPLETE_SENT_KEY = 'bt_api_plan_complete_sent';
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const TOKEN = /^[a-z0-9_]{1,40}$/;

/** A location/ref token, or undefined. Lowercase letters, digits and underscore only, so a crafted URL cannot inject values. */
export function cleanToken(raw: string | null | undefined): string | undefined {
  const v = (raw ?? '').trim().toLowerCase();
  return TOKEN.test(v) ? v : undefined;
}

export function refFromSearch(search: string): string | undefined {
  return cleanToken(new URLSearchParams(search).get(REF_PARAM));
}

/** Keep the first `bt_ref` of the tab session (the page the visitor came from), never overwrite it. */
export function rememberRef(search: string, session: KeyValueStore | null): void {
  try {
    const ref = refFromSearch(search);
    if (ref && session && !session.getItem(REF_KEY)) session.setItem(REF_KEY, ref);
  } catch { /* storage blocked */ }
}

export function storedRef(session: KeyValueStore | null): string | undefined {
  try { return cleanToken(session?.getItem(REF_KEY)); } catch { return undefined; }
}

/** Where on the docs/console a plan link sits. An explicit `data-api-plan-location` wins. */
export function locationForLink(input: { explicit?: string | null; pathname: string; inHeader: boolean; targetPath: string }): string {
  const explicit = cleanToken(input.explicit);
  if (explicit) return explicit;
  const target = input.targetPath.startsWith('/console/billing') ? 'billing' : 'signup';
  if (input.inHeader) return `docs_nav_${target}`;
  if (input.pathname === '/') return `docs_home_${target}`;
  if (input.pathname.startsWith('/console')) return `console_${target}`;
  return `docs_content_${target}`;
}

export function buildParams(location: string, ref: string | undefined, extra: ApiPlanParams = {}): ApiPlanParams {
  return { location, ...(ref ? { ref } : {}), ...extra, transport_type: 'beacon' };
}

/** Sends through gtag when the page has it (only after analytics consent). Returns whether it was sent. Never throws. */
export function sendApiPlanEvent(gtag: GtagLike | undefined, name: ApiPlanEventName, params: ApiPlanParams): boolean {
  if (typeof gtag !== 'function') return false;
  try { gtag('event', name, params); return true; } catch { return false; }
}

export function planParams(n: 1 | 3 | 10, interval: 'Monthly' | 'Yearly'): ApiPlanParams {
  return { plan: `API-USD-${interval}-N${n}`, numbers: n, interval: interval.toLowerCase() };
}

/** First call after a checkout_open reports the return; a refresh of the same tab does not repeat it. */
export function shouldReportComplete(session: KeyValueStore | null): boolean {
  try {
    if (!session) return true;
    if (session.getItem(COMPLETE_SENT_KEY)) return false;
    session.setItem(COMPLETE_SENT_KEY, '1');
    return true;
  } catch { return true; }
}

export function markCheckoutOpened(session: KeyValueStore | null, plan: ApiPlanParams): void {
  try {
    session?.setItem(PENDING_PLAN_KEY, JSON.stringify(plan));
    session?.removeItem(COMPLETE_SENT_KEY);
  } catch { /* storage blocked */ }
}

export function pendingPlan(session: KeyValueStore | null): ApiPlanParams {
  try {
    const raw = session?.getItem(PENDING_PLAN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(parsed)) return {};
    const out: ApiPlanParams = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    return out;
  } catch { return {}; }
}
