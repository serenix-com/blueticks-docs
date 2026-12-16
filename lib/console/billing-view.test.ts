import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { billingView, parseOwnedPlans, parseSubscriptions, type OwnedSubscription } from './billing-view';

describe('parseOwnedPlans', () => {
  it('reads the API plans from the owned item ids and ignores every other item', () => {
    expect(parseOwnedPlans(['API-USD-Monthly-N3', 'Pro-USD-Yearly', 'credits-pack'])).toEqual([{ n: 3, interval: 'Monthly' }]);
  });
  it('keeps several plans, in the order given', () => {
    expect(parseOwnedPlans(['API-USD-Yearly-N10', 'API-USD-Monthly-N1'])).toEqual([{ n: 10, interval: 'Yearly' }, { n: 1, interval: 'Monthly' }]);
  });
  it('drops sizes and intervals the page does not sell', () => {
    expect(parseOwnedPlans(['API-USD-Monthly-N2', 'API-USD-Weekly-N1', 'API-EUR-Monthly-N1'])).toEqual([]);
  });
});

describe('billingView', () => {
  it('is loading until the lookup answers', () => {
    expect(billingView(null)).toEqual({ kind: 'loading' });
  });
  it('one plan: shows it as current, with the manage action', () => {
    expect(billingView({ status: 'loaded', itemPriceIds: ['API-USD-Monthly-N1'], overdue: false }))
      .toEqual({ kind: 'owned', plans: [{ n: 1, interval: 'Monthly' }], overdue: false });
  });
  it('several plans: all of them are current', () => {
    const v = billingView({ status: 'loaded', itemPriceIds: ['API-USD-Monthly-N1', 'API-USD-Yearly-N3'], overdue: false });
    expect(v).toMatchObject({ kind: 'owned' });
    expect(v.kind === 'owned' && v.plans).toHaveLength(2);
  });
  it('no plan (or only non-API items): keeps "Choose a plan"', () => {
    expect(billingView({ status: 'loaded', itemPriceIds: [], overdue: false })).toEqual({ kind: 'choose' });
    expect(billingView({ status: 'loaded', itemPriceIds: ['Pro-USD-Yearly'], overdue: false })).toEqual({ kind: 'choose' });
  });
  it('payment overdue: still the current plan, flagged', () => {
    expect(billingView({ status: 'loaded', itemPriceIds: ['API-USD-Monthly-N1'], overdue: true })).toMatchObject({ kind: 'owned', overdue: true });
  });
  it('lookup failed: an error, never "Choose a plan" (nobody buys twice)', () => {
    expect(billingView({ status: 'failed' })).toEqual({ kind: 'error' });
  });
});

describe('loadBilling', () => {
  const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status });
  beforeEach(() => {
    const store = new Map<string, string>([['bt-console-token', 'jwt'], ['bt-console-workspace', 'ws']]);
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: () => undefined, removeItem: () => undefined } });
    vi.resetModules();
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  const stub = (owned: Response | Error, balance: Response | Error) => vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => {
    const parsed: unknown = JSON.parse(String(init.body));
    const cmd = typeof parsed === 'object' && parsed !== null && 'cmd' in parsed ? parsed.cmd : undefined;
    const r = cmd === 'chargebee.getOwnedSubscriptionItemIds' ? owned : balance;
    if (r instanceof Error) throw r;
    return r.clone();
  }));

  it('reads the owned items and the overdue flag from the account actions', async () => {
    stub(json(201, { itemPriceIds: ['API-USD-Monthly-N1'] }), json(201, { hasOutstanding: true }));
    const { loadBilling } = await import('./api');
    await expect(loadBilling()).resolves.toEqual({ status: 'loaded', itemPriceIds: ['API-USD-Monthly-N1'], overdue: true });
  });
  it('a failing owned-items call is a failed lookup, even if the balance call works', async () => {
    stub(json(500, { message: 'x' }), json(201, { hasOutstanding: false }));
    const { loadBilling } = await import('./api');
    await expect(loadBilling()).resolves.toEqual({ status: 'failed' });
  });
  it('an unreadable owned-items answer is a failed lookup, not an empty plan list', async () => {
    stub(json(201, { something: 'else' }), json(201, { hasOutstanding: false }));
    const { loadBilling } = await import('./api');
    await expect(loadBilling()).resolves.toEqual({ status: 'failed' });
  });
  it('a subscriptions field that is present but malformed is a failed lookup, never a fallback', async () => {
    for (const bad of ['x', null, [{ status: 'active' }], [{ status: 'active', itemPriceIds: [1], overdue: false, live: true }]]) {
      stub(json(201, { itemPriceIds: ['API-USD-Monthly-N1'], subscriptions: bad }), json(201, { hasOutstanding: false }));
      vi.resetModules();
      const { loadBilling } = await import('./api');
      await expect(loadBilling()).resolves.toEqual({ status: 'failed' });
    }
  });
  it('a MISSING subscriptions field falls back to the item ids', async () => {
    stub(json(201, { itemPriceIds: ['API-USD-Monthly-N1'] }), json(201, { hasOutstanding: false }));
    const { loadBilling } = await import('./api');
    await expect(loadBilling()).resolves.toEqual({ status: 'loaded', itemPriceIds: ['API-USD-Monthly-N1'], overdue: false });
  });
  it('a failing balance call only drops the overdue note', async () => {
    stub(json(201, { itemPriceIds: ['API-USD-Yearly-N3'] }), new Error('down'));
    const { loadBilling } = await import('./api');
    await expect(loadBilling()).resolves.toEqual({ status: 'loaded', itemPriceIds: ['API-USD-Yearly-N3'], overdue: false });
  });
  it('the manage link must be https', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(201, { portal_session_url: 'http://x.example/p' })));
    const { portalUrl } = await import('./api');
    await expect(portalUrl()).rejects.toThrow('No billing link');
  });
});

const sub = (o: Partial<OwnedSubscription>): OwnedSubscription => ({ status: 'active', itemPriceIds: ['API-USD-Monthly-N1'], endsAt: null, overdue: false, live: true, ...o });
const loaded = (subscriptions: OwnedSubscription[], ids: string[] = []) => ({ status: 'loaded' as const, itemPriceIds: ids, overdue: false, subscriptions });

describe('billingView with the subscriptions field', () => {
  it('new answer: live subscriptions are the plans; overdue comes from them', () => {
    expect(billingView(loaded([sub({ overdue: true })]))).toEqual({ kind: 'owned', plans: [{ n: 1, interval: 'Monthly' }], overdue: true });
  });
  it('old answer (no subscriptions): falls back to the item ids', () => {
    expect(billingView({ status: 'loaded', itemPriceIds: ['API-USD-Yearly-N3'], overdue: true })).toEqual({ kind: 'owned', plans: [{ n: 3, interval: 'Yearly' }], overdue: true });
  });
  it('newest cancelled, an older one live: the live plan shows, so no second one is offered', () => {
    const v = billingView(loaded([sub({ status: 'cancelled', live: false, itemPriceIds: ['API-USD-Monthly-N10'] }), sub({ itemPriceIds: ['API-USD-Yearly-N3'] })], []));
    expect(v).toEqual({ kind: 'owned', plans: [{ n: 3, interval: 'Yearly' }], overdue: false });
  });
  it('only cancelled ones: choose a plan', () => {
    expect(billingView(loaded([sub({ status: 'cancelled', live: false })]))).toEqual({ kind: 'choose' });
  });
  it('cancelled but still running: shows the plan with its end date', () => {
    expect(billingView(loaded([sub({ status: 'non_renewing', endsAt: 1800000000 })]))).toEqual({ kind: 'owned', plans: [{ n: 1, interval: 'Monthly', endsAt: 1800000000 }], overdue: false });
  });
});

describe('parseSubscriptions', () => {
  it('accepts the backend shape', () => {
    expect(parseSubscriptions([{ status: 'active', itemPriceIds: ['a'], endsAt: null, overdue: false, live: true }])).toEqual([sub({ itemPriceIds: ['a'] })]);
  });
  it('anything malformed is null', () => {
    expect(parseSubscriptions(undefined)).toBeNull();
    expect(parseSubscriptions('x')).toBeNull();
    expect(parseSubscriptions([{ status: 'active' }])).toBeNull();
    expect(parseSubscriptions([{ status: 'active', itemPriceIds: [1], overdue: false, live: true }])).toBeNull();
  });
  it('an empty list is valid: no live plan', () => {
    expect(parseSubscriptions([])).toEqual([]);
  });
});
