import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The console key lives in localStorage; give node a minimal in-memory one.
function installStorage(): Map<string, string> {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  vi.stubGlobal('window', { localStorage: storage });
  return store;
}

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status });

describe('console v1 calls', () => {
  let store: Map<string, string>;
  beforeEach(() => { store = installStorage(); vi.resetModules(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('re-mints the console key once when the stored one was revoked (401)', async () => {
    store.set('bt-console-token', 'jwt');
    store.set('bt-console-workspace', 'ws1');
    store.set('bt-console-key', 'bt_live_revoked');
    const seen: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      const auth = new Headers(init.headers).get('Authorization') ?? '';
      seen.push(`${init.method ?? 'GET'} ${url} ${auth}`);
      if (url.endsWith('internal/api-keys')) return json(201, { _id: 'k2', name: 'Console', keyPrefix: 'bt_live_new', createdAt: '2026-11-30', fullKey: 'bt_live_fresh' });
      if (auth === 'Bearer bt_live_revoked') return json(401, { message: 'revoked' });
      return json(200, []);
    }));
    const { listNumbers } = await import('./api');
    await expect(listNumbers()).resolves.toEqual([]);
    expect(store.get('bt-console-key')).toBe('bt_live_fresh');
    expect(seen.some((s) => s.includes('Bearer bt_live_fresh'))).toBe(true);
  });

  it('refuses a non-https checkout url', async () => {
    store.set('bt-console-token', 'jwt');
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { checkoutPageUrl: 'http://evil.example/x' })));
    const { checkoutUrl } = await import('./api');
    await expect(checkoutUrl(1, 'Monthly')).rejects.toThrow('No checkout link');
  });

  it('drops the previous account console key on login', async () => {
    store.set('bt-console-key', 'bt_live_accountA');
    vi.stubGlobal('fetch', vi.fn(async () => json(201, { accessToken: 'jwtB', user: { currentWorkspace: 'wsB' } })));
    const { login, session } = await import('./api');
    await login('b@example.com', 'pw');
    expect(session.consoleKey()).toBeNull();
    expect(session.workspaceId()).toBe('wsB');
  });
});
