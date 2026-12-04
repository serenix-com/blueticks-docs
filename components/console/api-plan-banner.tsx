'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { session } from '@/lib/console/api';
import { BANNER_DISMISS_KEY, bannerContent, type BannerSurface } from '@/lib/console/api-plan-banner';

function store(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

/** One line and one button. Clicks are counted by ApiPlanTracker through `data-api-plan-location`. */
export function ApiPlanBanner({ surface }: { surface: BannerSurface }) {
  const [shown, setShown] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    setSignedIn(Boolean(session.token()));
    let dismissed = false;
    try { dismissed = store()?.getItem(BANNER_DISMISS_KEY) === '1'; } catch { /* blocked */ }
    setShown(!dismissed);
  }, []);
  if (!shown) return null;
  const c = bannerContent(signedIn ? 'signed_in' : 'signed_out', surface);
  const dismiss = () => {
    try { store()?.setItem(BANNER_DISMISS_KEY, '1'); } catch { /* blocked */ }
    setShown(false);
  };
  return (
    <div data-testid="api-plan-banner" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b px-4 py-2 text-sm" style={{ background: 'var(--d-bg-2)', borderColor: 'var(--d-border-2)', color: 'var(--d-ink-2)' }}>
      <span>{c.line}</span>
      <Link href={c.href} data-api-plan-location={c.location} className="rounded-md px-3 py-1 font-medium" style={{ background: 'var(--bt-blue)', color: '#fff' }}>{c.cta}</Link>
      <button type="button" aria-label="Dismiss" onClick={dismiss} className="px-2" style={{ color: 'var(--d-ink-4)' }}>×</button>
    </div>
  );
}
