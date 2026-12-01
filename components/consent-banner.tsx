'use client';

import { useEffect, useState } from 'react';
import {
  CONSENT_CHANGE_EVENT,
  buildConsentCookie,
  buildStoredConsent,
  makeChoices,
  readConsentFromCookie,
  type ConsentChoices,
} from '@/lib/consent';

/** RFC 4122 v4 UUID (same shape blueticks.co writes into bt_consent). */
function newConsentId(): string {
  return crypto.randomUUID();
}

/**
 * Minimal consent banner, same pattern as blueticks.co: Accept all and Reject all with equal
 * prominence, shown until a current choice exists. It writes the shared `bt_consent` cookie
 * (.blueticks.co), so an answer given here also applies on blueticks.co and the web app, and the
 * reverse. Closing without a choice is not offered: no answer means no analytics.
 */
export function ConsentBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(readConsentFromCookie(document.cookie) === null);
  }, []);

  if (!open) return null;

  function choose(choices: ConsentChoices): void {
    const stored = buildStoredConsent({ consentId: newConsentId(), choices, now: new Date() });
    document.cookie = buildConsentCookie(stored, window.location.hostname);
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
    setOpen(false);
  }

  const button =
    'inline-flex min-h-10 flex-1 items-center justify-center rounded-full border-2 border-fd-foreground bg-fd-background px-4 py-2 text-sm font-semibold text-fd-foreground hover:bg-fd-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-fd-ring focus-visible:ring-offset-2 sm:flex-none';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[10000] flex justify-center p-2 sm:p-4">
      <div
        role="dialog"
        aria-labelledby="bt-consent-title"
        aria-describedby="bt-consent-desc"
        className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-fd-border bg-fd-popover p-4 text-fd-popover-foreground shadow-2xl"
      >
        <h2 id="bt-consent-title" className="text-base font-semibold">
          Your privacy choices
        </h2>
        <p id="bt-consent-desc" className="mt-1 text-sm leading-snug text-fd-muted-foreground">
          We use Google Analytics to understand how these docs are used. It stays off unless you accept. Your choice is shared with
          blueticks.co.{' '}
          <a className="underline" href="https://blueticks.co/privacy-policy">
            Privacy Policy
          </a>
          .
        </p>
        <div className="mt-3 flex flex-row gap-2">
          <button type="button" className={button} onClick={() => choose(makeChoices(true, true))}>
            Accept all
          </button>
          <button type="button" className={button} onClick={() => choose(makeChoices(false, false))}>
            Reject all
          </button>
        </div>
      </div>
    </div>
  );
}
