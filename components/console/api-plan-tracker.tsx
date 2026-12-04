'use client';
import { useEffect } from 'react';
import { buildParams, locationForLink, rememberRef, sendApiPlanEvent, storedRef } from '@/lib/console/api-plan-events';

function session(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

/**
 * #916: one delegated click listener for every Get-API-key / billing link on the docs and console (nav, home hero,
 * MDX content), plus the tab's first `bt_ref` tag. Renders nothing. Links need no per-link wiring; an explicit
 * `data-api-plan-location` on a link overrides the inferred location.
 */
export function ApiPlanTracker() {
  useEffect(() => {
    rememberRef(window.location.search, session());
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      const a = e.target.closest('a');
      if (!a) return;
      let url: URL;
      try { url = new URL(a.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      if (!url.pathname.startsWith('/console/signup') && !url.pathname.startsWith('/console/billing')) return;
      const location = locationForLink({
        explicit: a.getAttribute('data-api-plan-location'),
        pathname: window.location.pathname,
        inHeader: a.closest('header, nav') !== null,
        targetPath: url.pathname,
      });
      sendApiPlanEvent(window.gtag, 'api_plan_cta_click', buildParams(location, storedRef(session())));
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}
