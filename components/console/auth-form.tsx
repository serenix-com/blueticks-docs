'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login, signup } from '@/lib/console/api';
import { readConsoleSignupAttribution } from '@/lib/console/attribution-browser';
import { Button, Card, ErrorLine, Field, Shell, useSubmit } from './ui';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit(async () => {
    if (mode === 'signup') await signup(email, password, readConsoleSignupAttribution()); else await login(email, password);
    router.replace('/console/keys');
  });
  const isSignup = mode === 'signup';
  return (
    <Shell signedIn={false}>
      <Card title={isSignup ? 'Create your API account' : 'Sign in'}>
        <form onSubmit={submit}>
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field label="Password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={isSignup ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
          <ErrorLine message={error} />
          <Button type="submit" disabled={busy}>{busy ? 'One moment…' : isSignup ? 'Create account' : 'Sign in'}</Button>
        </form>
        <p className="mt-4 text-sm" style={{ color: 'var(--d-ink-3)' }}>
          {isSignup ? <>Already have an account? <Link className="underline" href="/console/login">Sign in</Link></> : <>New here? <Link className="underline" href="/console/signup">Create an account</Link></>}
        </p>
      </Card>
    </Shell>
  );
}
