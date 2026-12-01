'use client';

import { useEffect } from 'react';
import { CONSENT_CHANGE_EVENT } from '@/lib/consent';
import { loadGoogleAnalytics } from '@/lib/ga-loader';

function injectScript(src: string): void {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

/** Mounts once in the root layout. Renders nothing. */
export function AnalyticsLoader() {
  useEffect(() => {
    const apply = () => loadGoogleAnalytics(window, document.cookie, injectScript);
    apply();
    window.addEventListener(CONSENT_CHANGE_EVENT, apply);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, apply);
  }, []);
  return null;
}
