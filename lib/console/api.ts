// #2748 S6: typed client for the developer console. Talks to the Blueticks backend with the account JWT
// (keys, checkout) and with a console-owned API key (numbers). No `any`, every response is narrowed.
import { parseSubscriptions, type BillingLookup } from './billing-view';
import type { SignupAttributionBody } from './attribution';
import { trackConsoleSignupCompleted } from './attribution-browser';
import { friendlyError, NETWORK_MESSAGE, PHONE_FORMAT_MESSAGE, type ConsoleErrorCode, type ErrorBody } from './errors';

export const API_BASE: string = (process.env.NEXT_PUBLIC_CONSOLE_API_BASE ?? 'https://api.blueticks.co').replace(/\/$/, '');

const TOKEN_KEY = 'bt-console-token';
const WORKSPACE_KEY = 'bt-console-workspace';
const CONSOLE_KEY = 'bt-console-key';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly code?: ConsoleErrorCode) {
    super(message);
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string | null): void {
  try { if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

export const session = {
  token: () => read(TOKEN_KEY),
  workspaceId: () => read(WORKSPACE_KEY),
  consoleKey: () => read(CONSOLE_KEY),
  clear(): void { write(TOKEN_KEY, null); write(WORKSPACE_KEY, null); write(CONSOLE_KEY, null); },
};

/** The /v1 envelope's machine fields: `code`, and the `path` of each validation detail. */
function errorBody(json: unknown): ErrorBody {
  if (!isRecord(json)) return {};
  const paths = Array.isArray(json.details) ? json.details.flatMap((d) => (isRecord(d) && typeof d.path === 'string' ? [d.path] : [])) : [];
  return { ...(typeof json.code === 'string' ? { code: json.code } : {}), paths };
}

async function call(path: string, init: { method?: string; body?: unknown; bearer?: string | null }): Promise<unknown> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.bearer) headers.Authorization = `Bearer ${init.bearer}`;
  const method = init.method ?? 'GET';
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${path}`, { method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  } catch {
    throw new ApiError(0, NETWORK_MESSAGE);
  }
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!res.ok) {
    // Accounts without a paid plan share the free quota; on /v1 that wall means "pick a plan first".
    if (res.status === 429 && path.startsWith('v1/')) throw new ApiError(429, 'This account has no active plan yet. Choose one on the Billing page, then add a Number.');
    const raw = isRecord(json) ? str(json.message) ?? str(json.error) : null;
    const friendly = friendlyError({ path, method }, res.status, raw, errorBody(json));
    throw new ApiError(res.status, friendly.message, friendly.code);
  }
  return json;
}

function authed(): string {
  const t = session.token();
  if (!t) throw new ApiError(401, 'Not signed in');
  return t;
}

async function startSession(email: string, password: string): Promise<void> {
  const out = await call('authentication', { method: 'POST', body: { strategy: 'local', email: email.toLowerCase(), password } });
  if (!isRecord(out)) throw new ApiError(500, 'Unexpected login response');
  const token = str(out.accessToken);
  const user = isRecord(out.user) ? out.user : null;
  const workspace = user ? str(user.currentWorkspace) : null;
  if (!token || !workspace) throw new ApiError(500, 'Unexpected login response');
  // A new session never inherits the previous account's console key.
  write(CONSOLE_KEY, null);
  write(TOKEN_KEY, token);
  write(WORKSPACE_KEY, workspace);
}

export async function login(email: string, password: string): Promise<void> {
  await startSession(email, password);
}

/**
 * The backend only treats this as a console account when the browser Origin is a console host (server-checked).
 * #51: carries the same attribution fields as the web app's email signup (see lib/console/attribution.ts).
 */
export async function signup(email: string, password: string, attribution: SignupAttributionBody = { analytics_consent: false }): Promise<void> {
  await call('users', { method: 'POST', body: { cmd: 'register', email: email.toLowerCase(), password, ...attribution, signup_context: 'dev_console' } });
  // The register call throws for an existing email, so this counts new accounts only.
  trackConsoleSignupCompleted();
  await startSession(email, password);
}

export interface ApiKeyRow { id: string; name: string; keyPrefix: string; createdAt: string; lastUsedAt: string | null; revoked: boolean }

function toKey(v: unknown): ApiKeyRow | null {
  if (!isRecord(v)) return null;
  const id = str(v._id) ?? str(v.id);
  const name = str(v.name);
  const keyPrefix = str(v.keyPrefix);
  const createdAt = str(v.createdAt);
  if (!id || !name || !keyPrefix || !createdAt) return null;
  return { id, name, keyPrefix, createdAt, lastUsedAt: str(v.lastUsedAt), revoked: str(v.revokedAt) !== null };
}

export async function listKeys(): Promise<ApiKeyRow[]> {
  const ws = session.workspaceId();
  const out = await call(`internal/api-keys?workspaceId=${encodeURIComponent(ws ?? '')}`, { bearer: authed() });
  const rows = Array.isArray(out) ? out : isRecord(out) && Array.isArray(out.data) ? out.data : [];
  return rows.map(toKey).filter((k): k is ApiKeyRow => k !== null);
}

/** BE#3279 (#2794): `origin: 'console'` marks the key the console mints for itself, so the backend rotates it. */
type KeyOrigin = 'console';

export function createKey(name: string, scopes?: string[]): Promise<{ row: ApiKeyRow; fullKey: string }> {
  return mintKey(name, scopes);
}

async function mintKey(name: string, scopes?: string[], origin?: KeyOrigin): Promise<{ row: ApiKeyRow; fullKey: string }> {
  const ws = session.workspaceId();
  const out = await call('internal/api-keys', { method: 'POST', bearer: authed(), body: { workspaceId: ws, name, ...(scopes ? { scopes } : {}), ...(origin ? { origin } : {}) } });
  const row = toKey(out);
  const fullKey = isRecord(out) ? str(out.fullKey) : null;
  if (!row || !fullKey) throw new ApiError(500, 'Unexpected key response');
  return { row, fullKey };
}

export async function revokeKey(id: string): Promise<void> {
  await call(`internal/api-keys/${encodeURIComponent(id)}`, { method: 'PATCH', bearer: authed(), body: { revokedAt: new Date().toISOString() } });
}

/** Numbers use the public /v1 API, so the console mints (once) and reuses its own key. */
let pendingConsoleKey: Promise<string> | null = null;

export function consoleKey(): Promise<string> {
  const existing = session.consoleKey();
  if (existing) return Promise.resolve(existing);
  // One mint at a time: the numbers page fires several calls on load.
  // origin 'console': the backend revokes this creator's earlier console keys instead of leaking one per login.
  pendingConsoleKey ??= mintKey('Console', ['engines:read', 'engines:write'], 'console')
    .then(({ fullKey }) => { write(CONSOLE_KEY, fullKey); return fullKey; })
    .finally(() => { pendingConsoleKey = null; });
  return pendingConsoleKey;
}

export type NumberStatus = 'starting' | 'qr' | 'pairing_code' | 'link_failed' | 'syncing' | 'connected' | 'reconnecting' | 'offline' | 'removed' | 'disconnected';
/** `expiresAt`: ISO time the link code stops working (#1253); null with no code. */
export interface NumberRow { id: string; phoneNumber: string | null; status: string; qr: string | null; pairingCode: string | null; expiresAt: string | null; linkError: string | null }

function toNumber(v: unknown): NumberRow | null {
  if (!isRecord(v)) return null;
  const id = str(v.id);
  const status = str(v.status);
  if (!id || !status) return null;
  return { id, phoneNumber: str(v.phone_number), status, qr: str(v.qr), pairingCode: str(v.pairing_code), expiresAt: str(v.expires_at), linkError: str(v.link_error) };
}

/** #1253: /v1 wraps every 2xx object as `{ success: true, data: <object> }`; a bare object (older backend) passes through. */
function unwrapOne(out: unknown): unknown {
  return isRecord(out) && out.success === true && isRecord(out.data) ? out.data : out;
}

/** A /v1 call with the console key; if the key was revoked (401), forget it and mint a fresh one once. */
async function v1(path: string, init: { method?: string; body?: unknown }): Promise<unknown> {
  try {
    return await call(path, { ...init, bearer: await consoleKey() });
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    write(CONSOLE_KEY, null);
    return call(path, { ...init, bearer: await consoleKey() });
  }
}

export async function listNumbers(): Promise<NumberRow[]> {
  const out = await v1('v1/numbers', {});
  const rows = Array.isArray(out) ? out : isRecord(out) && Array.isArray(out.data) ? out.data : [];
  return rows.map(toNumber).filter((n): n is NumberRow => n !== null);
}

export async function addNumber(linkMethod: 'qr' | 'pairing_code', phone?: string): Promise<NumberRow> {
  // A pairing code needs the number; stop here with the same plain message instead of a doomed POST.
  if (linkMethod === 'pairing_code' && (phone === undefined || phone.trim() === '')) throw new ApiError(400, PHONE_FORMAT_MESSAGE);
  const out = await v1('v1/numbers', {
    method: 'POST',
    body: { link_method: linkMethod, ...(phone ? { phone_number: phone } : {}) },
  });
  const row = toNumber(unwrapOne(out));
  if (!row) throw new ApiError(500, 'Unexpected number response');
  return row;
}

export async function getNumber(id: string): Promise<NumberRow> {
  const out = await v1(`v1/numbers/${encodeURIComponent(id)}`, {});
  const row = toNumber(unwrapOne(out));
  if (!row) throw new ApiError(500, 'Unexpected number response');
  return row;
}

export const API_PLANS = [
  { n: 1, label: '1 Number', monthly: 15, yearly: 144 },
  { n: 3, label: '3 Numbers', monthly: 39, yearly: 374 },
  { n: 10, label: '10 Numbers', monthly: 99, yearly: 950 },
] as const;

/** Chargebee hosted checkout; the backend returns to dev.blueticks.co/billing for console accounts (BE#3274). */
export async function checkoutUrl(n: 1 | 3 | 10, interval: 'Monthly' | 'Yearly'): Promise<string> {
  const out = await call('actions', { method: 'POST', bearer: authed(), body: { cmd: 'chargebee.getCheckoutPage', item_price_id: `API-USD-${interval}-N${n}` } });
  const url = isRecord(out) ? str(out.checkoutPageUrl) : null;
  if (!url || !url.startsWith('https://')) throw new ApiError(500, 'No checkout link returned');
  return url;
}

/** The account's current subscription items and overdue flag, from Chargebee through the backend. A failure to read the items is a failed lookup. */
export async function loadBilling(): Promise<BillingLookup> {
  const bearer = authed();
  const owned = call('actions', { method: 'POST', bearer, body: { cmd: 'chargebee.getOwnedSubscriptionItemIds' } });
  // Settled at once, so a rejection while the plan request is still awaited is never unhandled.
  const balance = call('actions', { method: 'POST', bearer, body: { cmd: 'chargebee.getOutstandingBalance' } }).then(
    (out): boolean => isRecord(out) && out.hasOutstanding === true,
    (): boolean => false,
  );
  let ids: string[] | null = null;
  let subscriptions: ReturnType<typeof parseSubscriptions> = null;
  try {
    const out = await owned;
    const raw = isRecord(out) ? out.itemPriceIds : null;
    if (Array.isArray(raw) && raw.every((x): x is string => typeof x === 'string')) ids = raw;
    if (isRecord(out) && out.subscriptions !== undefined) {
      // Present but unreadable is a failed lookup: falling back could show "Choose a plan" to someone with a live plan.
      subscriptions = parseSubscriptions(out.subscriptions);
      if (subscriptions === null) ids = null;
    }
  } catch { ids = null; }
  const overdue = await balance;
  return ids === null ? { status: 'failed' } : { status: 'loaded', itemPriceIds: ids, overdue, ...(subscriptions ? { subscriptions } : {}) };
}

/** Chargebee billing portal for the account's own plan. */
export async function portalUrl(): Promise<string> {
  const out = await call('actions', { method: 'POST', bearer: authed(), body: { cmd: 'chargebee.getPortalSessionUrl' } });
  const url = isRecord(out) ? str(out.portal_session_url) : null;
  if (!url || !url.startsWith('https://')) throw new ApiError(500, 'No billing link returned');
  return url;
}
