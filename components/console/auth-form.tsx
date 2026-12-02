'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { login, signup } from '@/lib/console/api';
import { readConsoleSignupAttribution } from '@/lib/console/attribution-browser';
import { stashSignInEmail, takeSignInEmail } from '@/lib/console/prefill';
import { showSignInShortcut } from '@/lib/console/submit-state';
import { Button, Card, ErrorLine, Field, Shell, useSubmit } from './ui';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // "Already registered" on signup stashes the address (sessionStorage, not the URL) so the user does not retype it.
  useEffect(() => {
    if (mode !== 'login') return;
    const prefill = takeSignInEmail();
    if (prefill) setEmail(prefill);
  }, [mode]);
  const { busy, error, code, submit, reset } = useSubmit(async () => {
    if (mode === 'signup') await signup(email, password, readConsoleSignupAttribution()); else await login(email, password);
    // A new API account has no plan yet: start on the plan picker; returning users go to their keys.
    router.replace(mode === 'signup' ? '/console/billing' : '/console/keys');
  });
  const isSignup = mode === 'signup';
  return (
    <Shell signedIn={false}>
      <Card title={isSignup ? 'Create your API account' : 'Sign in'}>
        <form onSubmit={submit}>
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => { setEmail(e.target.value); reset(); }} />
          <Field label="Password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={isSignup ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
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
    </Shell>
  );
}
