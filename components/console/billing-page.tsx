'use client';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { API_PLANS, checkoutUrl } from '@/lib/console/api';
import { perMonth } from '@/lib/console/per-month';
import { Button, Card, ErrorLine, Shell, useGuard, useSubmit } from './ui';

export function BillingPage() {
  const ok = useGuard();
  const params = useSearchParams();
  const [interval, setInterval] = useState<'Monthly' | 'Yearly'>('Monthly');
  const [target, setTarget] = useState<1 | 3 | 10>(1);
  const buy = useSubmit(async () => { window.location.assign(await checkoutUrl(target, interval)); });
  if (!ok) return null;
  return (
    <Shell signedIn>
      {params.has('purchaseSuccess') && <Card><p className="text-sm">Payment received. Your plan is active. Add a Number under <a className="underline" href="/console/numbers">Numbers</a>.</p></Card>}
      <Card title="Choose a plan">
        <p className="mb-4 text-sm" style={{ color: 'var(--d-ink-3)' }}>Each plan sets how many WhatsApp numbers you can connect under <a className="underline" href="/console/numbers">Numbers</a> and send from with your API key.</p>
        <div className="mb-4 flex gap-2 text-sm" role="group" aria-label="Billing interval">
          {(['Monthly', 'Yearly'] as const).map((i) => (
            <button key={i} type="button" aria-pressed={interval === i} onClick={() => setInterval(i)} className="rounded-lg border px-3 py-1" style={{ borderColor: interval === i ? 'var(--bt-blue)' : 'var(--d-border-2)' }}>
              {i}{i === 'Yearly' ? ' (20% off)' : ''}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {API_PLANS.map((p) => (
            <button key={p.n} type="button" aria-pressed={target === p.n} onClick={() => setTarget(p.n)} className="rounded-xl border p-4 text-left" style={{ borderColor: target === p.n ? 'var(--bt-blue)' : 'var(--d-border-2)' }}>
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
    </Shell>
  );
}
