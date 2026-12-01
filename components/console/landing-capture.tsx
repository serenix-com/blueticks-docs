'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { captureConsoleLanding } from '@/lib/console/attribution-browser';

/**
 * #51: records the tab's first docs/console page (landing, external referrer, utm_*, Meta click) for the console signup
 * body. First-party sessionStorage/localStorage only, nothing is sent until signup, renders nothing.
 */
export function LandingCapture() {
  const pathname = usePathname();
  useEffect(() => { captureConsoleLanding(); }, [pathname]);
  return null;
}
