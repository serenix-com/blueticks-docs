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

  it('marks the console\'s own key with origin "console" (BE#3279), and never a user-made key', async () => {
    store.set('bt-console-token', 'jwt');
    store.set('bt-console-workspace', 'ws1');
    const bodies: unknown[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return json(201, { _id: 'k1', name: 'Console', keyPrefix: 'bt_live_k', createdAt: '2026-12-01', fullKey: 'bt_live_minted' });
    }));
    const { consoleKey, createKey } = await import('./api');
    await expect(consoleKey()).resolves.toBe('bt_live_minted');
    await createKey('Production');
    expect(bodies).toEqual([
      { workspaceId: 'ws1', name: 'Console', scopes: ['engines:read', 'engines:write'], origin: 'console' },
      { workspaceId: 'ws1', name: 'Production' },
    ]);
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

describe('console signup (#51)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  async function runSignup(cookie: string): Promise<{ body: Record<string, unknown>; events: unknown[][] }> {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
    const events: unknown[][] = [];
    vi.stubGlobal('window', { localStorage: storage, sessionStorage: storage, location: { href: 'https://dev.blueticks.co/console/signup?utm_source=hn' }, gtag: (...args: unknown[]) => { events.push(args); } });
    vi.stubGlobal('document', { cookie, referrer: '' });
    let body: Record<string, unknown> = {};
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/users')) { body = JSON.parse(String(init.body)); return json(201, { _id: 'u1' }); }
      return json(201, { accessToken: 'jwt', user: { currentWorkspace: 'ws' } });
    }));
    vi.resetModules();
    const { signup } = await import('./api');
    const { readConsoleSignupAttribution } = await import('./attribution-browser');
    await signup('New@Example.com', 'password1', readConsoleSignupAttribution());
    return { body, events };
  }

  it('posts the attribution fields with the dev_console context, and no GA event without consent', async () => {
    const { body, events } = await runSignup('');
    expect(body).toMatchObject({ cmd: 'register', email: 'new@example.com', signup_context: 'dev_console', analytics_consent: false, signup_attribution: { landing_page: 'https://dev.blueticks.co/console/signup', utm_source: 'hn' } });
    expect(events).toEqual([]);
  });

  it('fires website_signup_completed with signup_location=dev_console only with analytics consent', async () => {
    const consent = encodeURIComponent(JSON.stringify({ v: 1, consentId: 'c1', choices: { analytics: true, marketing: false, functional: true }, policyVersion: '2026-10-21', bannerVersion: '1', ts: '2026-11-30T09:00:00.000Z' }));
    const { body, events } = await runSignup(`bt_consent=${consent}`);
    expect(body.analytics_consent).toBe(true);
    expect(events).toEqual([['event', 'website_signup_completed', { event_category: 'conversion', signup_location: 'dev_console', method: 'email', transport_type: 'beacon' }]]);
  });
});

describe('signup duplicate email', () => {
  beforeEach(() => { vi.resetModules(); installStorage(); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('409 + duplicate text becomes ApiError code email_taken with no raw text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(409, { name: 'Conflict', message: 'email: value already exists.', code: 409 })));
    const { signup, ApiError } = await import('./api');
    const err = await signup('a@b.co', 'password1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    if (err instanceof ApiError) {
      expect(err.code).toBe('email_taken');
      expect(err.message).not.toMatch(/value already exists/);
    }
  });
  it('the same text on a 500 is not email_taken', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(500, { message: 'email: value already exists.' })));
    const { signup, ApiError } = await import('./api');
    const err = await signup('a@b.co', 'password1').catch((e: unknown) => e);
    expect(err instanceof ApiError && err.code).toBeFalsy();
  });
});

describe('Add Number end to end (#2839)', () => {
  beforeEach(() => { const s = installStorage(); s.set('bt-console-key', 'bt_live_k'); vi.resetModules(); });
  afterEach(() => { vi.unstubAllGlobals(); });
  // The exact body prod returned for a bare-digits phone number (zod 400 through the v1 error envelope).
  const BE_BODY = {
    code: 'invalid_request',
    message: 'phone_number: phone_number must be E.164 (+digits)',
    requestId: 'r', request_id: 'r',
    details: [{ path: 'phone_number', code: 'invalid_string', message: 'phone_number must be E.164 (+digits)' }],
  };
  it('turns that body into the plain "+ and country code" message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(400, BE_BODY)));
    const { addNumber } = await import('./api');
    const { PHONE_FORMAT_MESSAGE } = await import('./errors');
    await expect(addNumber('pairing_code', '+35797418529')).rejects.toMatchObject({ status: 400, message: PHONE_FORMAT_MESSAGE });
  });
  it('maps the "required" 400 (phone_number missing) the same way, by path not text', async () => {
    const body = {
      code: 'invalid_request',
      message: 'phone_number: phone_number is required when link_method is pairing_code',
      requestId: 'r', request_id: 'r',
      details: [{ path: 'phone_number', code: 'custom', message: 'phone_number is required when link_method is pairing_code' }],
    };
    vi.stubGlobal('fetch', vi.fn(async () => json(400, body)));
    const { addNumber } = await import('./api');
    const { PHONE_FORMAT_MESSAGE } = await import('./errors');
    await expect(addNumber('pairing_code', '+35797418529')).rejects.toMatchObject({ message: PHONE_FORMAT_MESSAGE });
  });
  it('blocks an empty phone for a pairing code before any request', async () => {
    const fetchMock = vi.fn(async () => json(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    const { addNumber } = await import('./api');
    const { PHONE_FORMAT_MESSAGE } = await import('./errors');
    await expect(addNumber('pairing_code', '  ')).rejects.toMatchObject({ status: 400, message: PHONE_FORMAT_MESSAGE });
    await expect(addNumber('pairing_code')).rejects.toMatchObject({ message: PHONE_FORMAT_MESSAGE });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// #1253: every 2xx /v1 body is wrapped as { success: true, data: <object> } (backend success-envelope.ts). The console
// read `id`/`status` at the top level, so a created Number threw "Unexpected number response" and every poll failed.
describe('Number responses inside the /v1 success envelope (#1253)', () => {
  beforeEach(() => { const s = installStorage(); s.set('bt-console-key', 'bt_live_k'); vi.resetModules(); });
  afterEach(() => { vi.unstubAllGlobals(); });
  // The shape prod returns: nulls are stripped by the envelope, so a field can be absent.
  const ROW = { id: '6b21ace76f2c4e5a59f5800e', status: 'pairing_code', phone_number: '+35797418529', pairing_code: 'ABCD-EFGH', expires_at: '2026-12-15T21:14:19.672Z' };
  const EXPECTED = { id: ROW.id, phoneNumber: ROW.phone_number, status: 'pairing_code', qr: null, pairingCode: 'ABCD-EFGH', expiresAt: ROW.expires_at, linkError: null };

  it('POST /v1/numbers returns the created Number, no "Unexpected number response"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(201, { success: true, data: ROW })));
    const { addNumber } = await import('./api');
    await expect(addNumber('pairing_code', '+35797418529')).resolves.toEqual(EXPECTED);
  });
  it('GET /v1/numbers/:id (the 3 s poll) reads the Number with its code expiry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { success: true, data: ROW })));
    const { getNumber } = await import('./api');
    await expect(getNumber(ROW.id)).resolves.toEqual(EXPECTED);
  });
  it('GET /v1/numbers lists the Numbers inside the envelope', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { success: true, data: [ROW, { id: 'x', status: 'connected' }] })));
    const { listNumbers } = await import('./api');
    await expect(listNumbers()).resolves.toEqual([EXPECTED, { id: 'x', phoneNumber: null, status: 'connected', qr: null, pairingCode: null, expiresAt: null, linkError: null }]);
  });
  it('still reads a bare object (an older backend without the envelope)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, ROW)));
    const { getNumber } = await import('./api');
    await expect(getNumber(ROW.id)).resolves.toEqual(EXPECTED);
  });
});
