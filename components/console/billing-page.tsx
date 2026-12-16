'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { API_PLANS, checkoutUrl, loadBilling, portalUrl } from '@/lib/console/api';
import { billingView, type BillingLookup, type OwnedPlan } from '@/lib/console/billing-view';
import { buildParams, markCheckoutOpened, pendingPlan, planParams, sendApiPlanEvent, shouldReportComplete, storedRef } from '@/lib/console/api-plan-events';
import { perMonth } from '@/lib/console/per-month';
import { Button, Card, ErrorLine, Shell, useGuard, useSubmit } from './ui';

function sessionOf(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

function planLabel(p: OwnedPlan): string {
  const found = API_PLANS.find((x) => x.n === p.n);
  const base = `${found?.label ?? `${p.n} Numbers`}, billed ${p.interval === 'Yearly' ? 'yearly' : 'monthly'}`;
  return p.endsAt === undefined ? base : `${base} (cancelled, runs until ${new Date(p.endsAt * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })})`;
}

export function BillingPage() {
  const ok = useGuard();
  const params = useSearchParams();
  const [interval, setInterval] = useState<'Monthly' | 'Yearly'>('Monthly');
  const [target, setTarget] = useState<1 | 3 | 10>(1);
  const buy = useSubmit(async () => {
    const url = await checkoutUrl(target, interval);
    // #916: after the link resolves (a refused checkout never counts), before leaving the page.
    const plan = planParams(target, interval);
    markCheckoutOpened(sessionOf(), plan);
    sendApiPlanEvent(window.gtag, 'api_plan_checkout_open', buildParams('console_billing', storedRef(sessionOf()), plan));
    window.location.assign(url);
  });
  const [lookup, setLookup] = useState<BillingLookup | null>(null);
  const manage = useSubmit(async () => { window.location.assign(await portalUrl()); });
  useEffect(() => {
    if (!ok) return;
    let live = true;
    void loadBilling().then((l) => { if (live) setLookup(l); }, () => { if (live) setLookup({ status: 'failed' }); });
    return () => { live = false; };
  }, [ok]);
  const view = billingView(lookup);
  const purchased = params.has('purchaseSuccess');
  // #916: soft signal. Chargebee returns here with ?purchaseSuccess; anyone opening that URL signed in fires it once per tab.
  useEffect(() => {
    if (!ok || !purchased || !shouldReportComplete(sessionOf())) return;
    sendApiPlanEvent(window.gtag, 'api_plan_checkout_complete', buildParams('console_billing', storedRef(sessionOf()), pendingPlan(sessionOf())));
  }, [ok, purchased]);
  if (!ok) return null;
  return (
    <Shell signedIn>
      {purchased && <Card><p className="text-sm">Payment received. Your plan is active. Add a Number under <a className="underline" href="/console/numbers">Numbers</a>.</p></Card>}
      {view.kind === 'loading' && <Card title="Your plan"><p className="text-sm" style={{ color: 'var(--d-ink-3)' }}>Loading your plan…</p></Card>}
      {view.kind === 'error' && (
        <Card title="Your plan">
          <p className="text-sm" role="alert">We could not load your plan. Reload the page to try again. Until it loads, plans cannot be bought from this page, so you are not charged twice.</p>
        </Card>
      )}
      {view.kind === 'owned' && (
        <Card title="Current plan">
          <ul className="mb-3 text-sm">{view.plans.map((p) => <li key={`${p.n}-${p.interval}`} className="font-semibold">{planLabel(p)}</li>)}</ul>
          {view.overdue && <p className="mb-3 text-sm" role="alert">A payment for this plan is overdue. Update your payment method in the billing portal to keep it active.</p>}
          <ErrorLine message={manage.error} />
          <Button type="button" disabled={manage.busy} onClick={() => { void manage.submit(); }}>{manage.busy ? 'Opening…' : 'Manage plan'}</Button>
        </Card>
      )}
      {view.kind === 'choose' && (
      <Card title="Choose a plan">
          <p className="mb-4 text-sm" style={{ color: 'var(--d-ink-3)' }}>Pick how many WhatsApp numbers you want to send from with your API key. You connect them under <a className="underline" href="/console/numbers">Numbers</a>.</p>
          <div className="mb-4 flex gap-2 text-sm" role="group" aria-label="Billing interval">
            {(['Monthly', 'Yearly'] as const).map((i) => (
              <button key={i} type="button" aria-pressed={interval === i} onClick={() => setInterval(i)} className="rounded-lg border px-3 py-1" style={{ borderColor: interval === i ? 'var(--bt-blue)' : 'var(--d-border-2)' }}>
                {i}{i === 'Yearly' ? ' (20% off)' : ''}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {API_PLANS.map((p) => (
              <button key={p.n} type="button" aria-pressed={target === p.n} onClick={() => { setTarget(p.n); sendApiPlanEvent(window.gtag, 'api_plan_cta_click', buildParams('console_billing_select', storedRef(sessionOf()), planParams(p.n, interval))); }} className="rounded-xl border p-4 text-left" style={{ borderColor: target === p.n ? 'var(--bt-blue)' : 'var(--d-border-2)' }}>
                <div className="font-semibold">{p.label}</div>
                <div className="text-sm" style={{ color: 'var(--d-ink-3)' }}>{interval === 'Monthly' ? `$${p.monthly}/month` : `$${p.yearly}/year (${perMonth(p.yearly)}/month)`}</div>
              </button>
            ))}
          </div>
          <div className="mt-4">
            <ErrorLine message={buy.error} />
            <Button type="button" disabled={buy.busy} onClick={() => { void buy.submit(); }}>{buy.busy ? 'Opening checkout…' : 'Continue to checkout'}</Button>
          </div>
        </Card>
      )}
    </Shell>
  );
}
