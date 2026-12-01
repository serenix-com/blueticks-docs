'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import { session } from '@/lib/console/api';
import { failureState } from '@/lib/console/submit-state';
import type { ConsoleErrorCode } from '@/lib/console/errors';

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

const MUTED = { color: 'var(--d-ink-3)' } as const;

export function Shell({ children, signedIn, wide = false }: { children: ReactNode; signedIn: boolean; wide?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div style={{ color: 'var(--d-ink)' }}>
      <header className="sticky top-0 z-10 border-b backdrop-blur" style={{ background: 'color-mix(in srgb, var(--d-bg) 88%, transparent)', borderColor: 'var(--d-border)' }}>
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span aria-hidden className="inline-block h-5 w-5 rounded-md" style={{ background: 'linear-gradient(135deg, var(--bt-blue-glow), var(--bt-blue-deep))' }} />
            Blueticks <span style={MUTED}>API</span>
          </Link>
          {signedIn && (
            <nav aria-label="Console" className="flex gap-1 text-sm">
              {NAV.map((n) => {
                const active = pathname === n.href;
                return (
                  <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined} className="rounded-md px-3 py-1.5" style={{ color: active ? 'var(--d-ink)' : 'var(--d-ink-3)', background: active ? 'var(--d-bg-3)' : 'transparent' }}>
                    {n.label}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-4 text-sm">
            <Link href="/docs" style={MUTED}>Docs</Link>
            {signedIn && (
              <button type="button" style={{ color: 'var(--d-ink-4)' }} onClick={() => { session.clear(); router.replace('/console/login'); }}>
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>
      <div className={`mx-auto w-full px-4 py-8 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>{children}</div>
    </div>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm" style={MUTED}>{subtitle}</p>
    </div>
  );
}

export function Card({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mb-5 rounded-xl border p-5" style={{ background: 'var(--d-bg-2)', borderColor: 'var(--d-border-2)' }}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, ...props }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="mb-4 block text-sm">
      <span className="mb-1.5 block font-medium" style={{ color: 'var(--d-ink-2)' }}>{label}</span>
      <input {...props} className="w-full rounded-lg border px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-[var(--bt-blue)]" style={{ background: 'var(--d-bg)', borderColor: 'var(--d-border-2)', color: 'var(--d-ink)' }} />
      {hint && <span className="mt-1 block text-xs" style={{ color: 'var(--d-ink-4)' }}>{hint}</span>}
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
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg border px-3 py-2 text-sm" style={{ color: 'var(--bt-pink)', borderColor: 'color-mix(in srgb, var(--bt-pink) 40%, transparent)', background: 'color-mix(in srgb, var(--bt-pink) 8%, transparent)' }}>{message}</p>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed px-6 py-10 text-center" style={{ borderColor: 'var(--d-border-2)' }}>
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm" style={MUTED}>{body}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';
const TONE: Record<Tone, string> = { good: 'var(--bt-green)', warn: 'var(--bt-amber)', bad: 'var(--bt-pink)', neutral: 'var(--d-ink-4)' };

export function StatusChip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium" style={{ color: TONE[tone], borderColor: `color-mix(in srgb, ${TONE[tone]} 40%, transparent)` }}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: TONE[tone] }} />
      {children}
    </span>
  );
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button type="button" variant="ghost" onClick={() => {
      void navigator.clipboard.writeText(value).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1500); }).catch(() => undefined);
    }}>
      {done ? 'Copied' : label}
    </Button>
  );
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
