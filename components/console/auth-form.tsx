'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { login, signup } from '@/lib/console/api';
import { readConsoleSignupAttribution } from '@/lib/console/attribution-browser';
import { stashSignInEmail, takeSignInEmail } from '@/lib/console/prefill';
import { showSignInShortcut } from '@/lib/console/submit-state';
import { Button, Card, CopyButton, ErrorLine, Field, Shell, useSubmit } from './ui';

const SNIPPET = `curl -X POST https://api.blueticks.co/v1/messages/972501234567@c.us \\
  -H "Authorization: Bearer $BLUETICKS_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"text": "Hello from the API"}'`;

const POINTS = [
  'Send and schedule WhatsApp messages from your own number.',
  'Create an API key as soon as you sign up.',
  'Link a number with a pairing code or QR.',
] as const;

function Pitch() {
  return (
    <div className="flex min-w-0 flex-col justify-center md:self-center">
      <h1 className="text-3xl font-semibold tracking-tight">WhatsApp messaging, as an API.</h1>
      <ul className="mt-5 space-y-3 text-sm" style={{ color: 'var(--d-ink-2)' }}>
        {POINTS.map((p) => (
          <li key={p} className="flex gap-3">
            <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--bt-green)' }} />
            {p}
          </li>
        ))}
      </ul>
      <div className="mt-6 min-w-0 overflow-hidden rounded-xl border" style={{ background: 'var(--d-bg-1)', borderColor: 'var(--d-border-2)' }}>
        <div className="flex items-center justify-between border-b px-4 py-2 text-xs" style={{ borderColor: 'var(--d-border)', color: 'var(--d-ink-4)' }}>
          <span>Send a message</span>
          <CopyButton value={SNIPPET} />
        </div>
        <pre className="whitespace-pre-wrap break-all p-4 text-xs leading-relaxed" style={{ color: 'var(--d-ink-2)' }}><code>{SNIPPET}</code></pre>
      </div>
    </div>
  );
}

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reveal, setReveal] = useState(false);
  // "Already registered" on signup stashes the address (sessionStorage, not the URL) so the user does not retype it.
  useEffect(() => {
    if (mode !== 'login') return;
    const prefill = takeSignInEmail();
    if (prefill) setEmail(prefill);
  }, [mode]);
  const { busy, error, code, submit, reset } = useSubmit(async () => {
    if (mode === 'signup') await signup(email, password, readConsoleSignupAttribution()); else await login(email, password);
    router.replace('/console/keys');
  });
  const isSignup = mode === 'signup';
  return (
    <Shell signedIn={false} wide>
      <div className="grid grid-cols-1 items-center gap-10 py-4 md:grid-cols-2">
        <div className="order-2 min-w-0 md:order-1"><Pitch /></div>
        <div className="order-1 min-w-0 md:order-2">
          <Card title={isSignup ? 'Create your API account' : 'Sign in to the console'}>
            <form onSubmit={submit}>
              <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => { setEmail(e.target.value); reset(); }} />
              <Field label="Password" type={reveal ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={isSignup ? 8 : undefined} hint={isSignup ? 'At least 8 characters.' : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
              <label className="-mt-2 mb-4 flex items-center gap-2 text-xs" style={{ color: 'var(--d-ink-3)' }}>
                <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} /> Show password
              </label>
              <ErrorLine message={error} />
              {showSignInShortcut(code) && (
                <Button type="button" style={{ width: '100%', marginBottom: '0.75rem' }} onClick={() => { stashSignInEmail(email); router.push('/console/login'); }}>
                  Sign in
                </Button>
              )}
              <Button type="submit" variant={showSignInShortcut(code) ? 'ghost' : 'primary'} disabled={busy} style={{ width: '100%' }}>{busy ? 'One moment…' : isSignup ? 'Create account' : 'Sign in'}</Button>
            </form>
            {!showSignInShortcut(code) && <p className="mt-4 text-sm" style={{ color: 'var(--d-ink-3)' }}>
              {isSignup ? <>Already have an account? <Link className="underline" href="/console/login">Sign in</Link></> : <>New here? <Link className="underline" href="/console/signup">Create an account</Link></>}
            </p>}
          </Card>
        </div>
      </div>
    </Shell>
  );
}
