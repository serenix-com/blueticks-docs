import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failureState, showSignInShortcut } from './submit-state';
import { ApiError } from './api';

function installSession(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal('window', { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } });
  return store;
}

describe('sign-in email handoff', () => {
  let store: Map<string, string>;
  beforeEach(() => { store = installSession(); vi.resetModules(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('hands the email over once, through sessionStorage and never the URL', async () => {
    const { stashSignInEmail, takeSignInEmail } = await import('./prefill');
    stashSignInEmail('dev@example.com');
    expect(store.size).toBe(1);
    expect(takeSignInEmail()).toBe('dev@example.com');
    expect(takeSignInEmail()).toBeNull();
  });
  it('returns null when nothing was stashed', async () => {
    const { takeSignInEmail } = await import('./prefill');
    expect(takeSignInEmail()).toBeNull();
  });
});

describe('failed-action state', () => {
  it('passes the ApiError code through', () => {
    expect(failureState(new ApiError(409, 'm', 'email_taken'))).toEqual({ error: 'm', code: 'email_taken' });
  });
  it('has no code for plain errors', () => {
    expect(failureState(new ApiError(500, 'x'))).toEqual({ error: 'x', code: null });
    expect(failureState(new Error('boom'))).toEqual({ error: 'boom', code: null });
    expect(failureState('weird').code).toBeNull();
  });
  it('shows the Sign in shortcut only for email_taken', () => {
    expect(showSignInShortcut('email_taken')).toBe(true);
    expect(showSignInShortcut('bad_credentials')).toBe(false);
    expect(showSignInShortcut(null)).toBe(false);
  });
});
