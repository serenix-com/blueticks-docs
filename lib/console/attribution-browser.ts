// #51: browser glue for lib/console/attribution.ts (reads document/window, never throws on the signup path).
import { buildSignupAttribution, captureLanding, readConsent, type KeyValueStore, type SignupAttributionBody } from './attribution';

function store(pick: () => Storage): KeyValueStore | null {
  try { return pick(); } catch { return null; }
}

/** Record this tab's first page (call once per page view, on every docs/console page). */
export function captureConsoleLanding(): void {
  try {
    captureLanding({
      href: window.location.href,
      referrer: document.referrer,
      nowIso: new Date().toISOString(),
      session: store(() => window.sessionStorage),
      local: store(() => window.localStorage),
    });
  } catch { /* never block a page */ }
}

/** The attribution fields for the register body; `{ analytics_consent: false }` when nothing is readable. */
export function readConsoleSignupAttribution(): SignupAttributionBody {
  try {
    return buildSignupAttribution({
      href: window.location.href,
      referrer: document.referrer,
      cookieString: document.cookie,
      nowMs: Date.now(),
      session: store(() => window.sessionStorage),
      local: store(() => window.localStorage),
    });
  } catch {
    return { analytics_consent: false };
  }
}

type Gtag = (command: 'event', name: string, params: Record<string, string | number | boolean>) => void;
function gtagOf(w: Window): Gtag | null {
  const g: unknown = Reflect.get(w, 'gtag');
  return typeof g === 'function' ? (command, name, params) => { Reflect.apply(g, w, [command, name, params]); } : null;
}

/**
 * GA4 `website_signup_completed` for a NEW console account, website pattern (signup-v3 / signup-section), only with
 * analytics consent from the `bt_consent` banner choice. The console's gtag itself is not consent-gated (listed on #51).
 */
export function trackConsoleSignupCompleted(): void {
  try {
    if (!readConsent(document.cookie).analytics) return;
    gtagOf(window)?.('event', 'website_signup_completed', {
      event_category: 'conversion',
      signup_location: 'dev_console',
      method: 'email',
      transport_type: 'beacon',
    });
  } catch { /* analytics never blocks signup */ }
}
