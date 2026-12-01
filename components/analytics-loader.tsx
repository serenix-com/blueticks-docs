'use client';

import { useEffect } from 'react';
import { CONSENT_CHANGE_EVENT, consentModeUpdate, ga4ConfigFor, hasAnalyticsConsent, readConsentFromCookie } from '@/lib/consent';

// Shared blueticks.co GA4 measurement ID.
const GA4_ID = 'G-RCEGPEQEZ5';

let loaded = false;

/**
 * Injects gtag.js and the GA4 config, once per page, and only after an explicit analytics grant.
 * Nothing is requested from Google before that. Consent Mode starts denied and is updated from
 * the stored choice before `config`, so the marketing signals follow the visitor's marketing choice.
 */
function loadGoogleAnalytics(): void {
  if (loaded) return;
  const stored = readConsentFromCookie(document.cookie);
  if (!stored) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  const dataLayer = window.dataLayer;
  // gtag.js needs the Arguments object itself, not an array.
  function gtag(..._args: unknown[]): void {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  }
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
  gtag('config', GA4_ID, ga4ConfigFor(window.location.hostname));
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`;
  document.head.appendChild(script);
}

/** Mounts once in the root layout. Renders nothing. */
export function AnalyticsLoader() {
  useEffect(() => {
    const apply = () => {
      if (hasAnalyticsConsent(document.cookie)) loadGoogleAnalytics();
    };
    apply();
    window.addEventListener(CONSENT_CHANGE_EVENT, apply);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, apply);
  }, []);
  return null;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}
