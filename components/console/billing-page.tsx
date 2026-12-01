'use client';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { API_PLANS, checkoutUrl } from '@/lib/console/api';
import { Button, Card, ErrorLine, PageTitle, Shell, useGuard, useSubmit } from './ui';

const INCLUDED = ['REST API and webhooks', 'Pairing-code or QR linking'] as const;

export function BillingPage() {
  const ok = useGuard();
  const params = useSearchParams();
  const [interval, setInterval] = useState<'Monthly' | 'Yearly'>('Monthly');
  const [target, setTarget] = useState<1 | 3 | 10>(3);
  const buy = useSubmit(async () => { window.location.assign(await checkoutUrl(target, interval)); });
  if (!ok) return null;
  return (
    <Shell signedIn wide>
      <PageTitle title="Billing" subtitle="API plans are separate from Blueticks app plans. Pick the number of WhatsApp Numbers you need." />
      {params.has('purchaseSuccess') && (
        <Card><p className="text-sm" style={{ color: 'var(--bt-green)' }}>Payment received. Your plan is active. Add a Number under <a className="underline" href="/console/numbers">Numbers</a>.</p></Card>
      )}
      <Card title="Choose a plan">
        <div className="mb-5 inline-flex rounded-lg border p-1 text-sm" role="group" aria-label="Billing interval" style={{ borderColor: 'var(--d-border-2)' }}>
          {(['Monthly', 'Yearly'] as const).map((i) => (
            <button key={i} type="button" aria-pressed={interval === i} onClick={() => setInterval(i)} className="min-h-9 rounded-md px-4" style={{ background: interval === i ? 'var(--bt-blue)' : 'transparent', color: interval === i ? '#fff' : 'var(--d-ink-3)' }}>
              {i}{i === 'Yearly' ? ' · 20% off' : ''}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {API_PLANS.map((p) => {
            const selected = target === p.n;
            return (
              <button key={p.n} type="button" aria-pressed={selected} onClick={() => setTarget(p.n)} className="relative rounded-xl border p-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--bt-blue-glow)]" style={{ borderColor: selected ? 'var(--bt-blue)' : 'var(--d-border-2)', background: selected ? 'color-mix(in srgb, var(--bt-blue) 8%, transparent)' : 'transparent' }}>
                {p.n === 3 && <span className="absolute right-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: 'var(--bt-blue)', color: '#fff' }}>Most popular</span>}
                <div className="font-semibold">{p.label}</div>
                <div className="mt-2 text-2xl font-semibold">${interval === 'Monthly' ? p.monthly : p.yearly}<span className="text-sm font-normal" style={{ color: 'var(--d-ink-3)' }}>{interval === 'Monthly' ? '/month' : '/year'}</span></div>
                <ul className="mt-3 space-y-1 text-xs" style={{ color: 'var(--d-ink-3)' }}>
                  {INCLUDED.map((f) => <li key={f}>✓ {f}</li>)}
                </ul>
              </button>
            );
          })}
        </div>
        <div className="mt-5">
          <ErrorLine message={buy.error} />
          <Button type="button" disabled={buy.busy} onClick={() => { void buy.submit(); }}>{buy.busy ? 'Opening checkout…' : 'Continue to checkout'}</Button>
        </div>
      </Card>
    </Shell>
  );
}
