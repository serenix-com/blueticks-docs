'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import { session } from '@/lib/console/api';
import { failureState } from '@/lib/console/submit-state';
import type { ConsoleErrorCode } from '@/lib/console/errors';
import { ApiPlanBanner } from './api-plan-banner';

export function useGuard(): boolean {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (session.token()) setOk(true);
    else router.replace('/console/login');
  }, [router]);
  return ok;
}

const NAV = [
  { href: '/console/keys', label: 'API keys' },
  { href: '/console/numbers', label: 'Numbers' },
  { href: '/console/billing', label: 'Billing' },
] as const;

export function Shell({ children, signedIn }: { children: ReactNode; signedIn: boolean }) {
  const router = useRouter();
  const onBilling = usePathname().startsWith('/console/billing'); // the plan page itself needs no banner
  return (
    <>
    {!onBilling && <ApiPlanBanner surface="console" />}
    <div className="mx-auto w-full max-w-3xl px-4 py-6" style={{ color: 'var(--d-ink)' }}>
      <header className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link href="/" className="font-semibold">Blueticks API</Link>
        {signedIn && NAV.map((n) => <Link key={n.href} href={n.href} className="text-sm underline-offset-4 hover:underline" style={{ color: 'var(--d-ink-3)' }}>{n.label}</Link>)}
        <Link href="/docs" className="text-sm underline-offset-4 hover:underline" style={{ color: 'var(--d-ink-3)' }}>Docs</Link>
        {signedIn && (
          <button type="button" className="ml-auto text-sm" style={{ color: 'var(--d-ink-4)' }} onClick={() => { session.clear(); router.replace('/console/login'); }}>
            Sign out
          </button>
        )}
      </header>
      {children}
    </div>
    </>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border p-4" style={{ background: 'var(--d-bg-2)', borderColor: 'var(--d-border-2)' }}>
      {title && <h2 className="mb-3 text-base font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="mb-3 block text-sm">
      <span className="mb-1 block" style={{ color: 'var(--d-ink-3)' }}>{label}</span>
      <input {...props} className="w-full rounded-lg border px-3 py-2 text-base" style={{ background: 'var(--d-bg)', borderColor: 'var(--d-border-2)', color: 'var(--d-ink)' }} />
    </label>
  );
}

export function Button({ children, variant = 'primary', style, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  const primary = variant === 'primary';
  return (
    <button {...props} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--bt-blue-glow)] disabled:opacity-50" style={{ background: primary ? 'var(--bt-blue)' : 'transparent', color: primary ? '#fff' : 'var(--d-ink-2)', border: primary ? 'none' : '1px solid var(--d-border-2)', ...style }}>
      {children}
    </button>
  );
}

export function ErrorLine({ message }: { message: string | null }) {
  return message ? <p role="alert" className="mb-3 text-sm" style={{ color: 'var(--bt-pink)' }}>{message}</p> : null;
}

export function useSubmit(action: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<ConsoleErrorCode | null>(null);
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setCode(null);
    try {
      await action();
    } catch (err) {
      const f = failureState(err);
      setError(f.error);
      setCode(f.code);
    } finally { setBusy(false); }
  };
  const reset = () => { setError(null); setCode(null); };
  return { busy, error, code, submit, reset };
}
