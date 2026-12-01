import { consentModeUpdate, ga4ConfigFor, readConsentFromCookie } from './consent';

// Shared blueticks.co GA4 measurement ID.
export const GA4_ID = 'G-RCEGPEQEZ5';

export type GtagFn = (...args: unknown[]) => void;

/** The parts of `window` the loader touches. */
export interface GaHost {
  dataLayer?: unknown[];
  gtag?: GtagFn;
  location: { hostname: string };
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    /** Defined only after an analytics grant; callers must treat it as optional. */
    gtag?: GtagFn;
  }
}

/**
 * Defines `window.gtag` and injects gtag.js plus the GA4 config, once per window, and only after
 * an explicit analytics grant. Before that there is no `window.gtag` and nothing is requested from
 * Google. Consent Mode starts denied and is updated from the stored choice before `config`, so the
 * marketing signals follow the visitor's marketing choice.
 */
export function loadGoogleAnalytics(host: GaHost, cookieString: string, injectScript: (src: string) => void): void {
  if (host.gtag) return;
  const stored = readConsentFromCookie(cookieString);
  if (!stored?.choices.analytics) return;
  const dataLayer = (host.dataLayer = host.dataLayer || []);
  // gtag.js needs the Arguments object itself, not an array.
  const gtag: GtagFn = function () {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  host.gtag = gtag;
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
  });
  gtag('consent', 'update', consentModeUpdate(stored.choices));
  gtag('js', new Date());
  gtag('config', GA4_ID, ga4ConfigFor(host.location.hostname));
  injectScript(`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`);
}
