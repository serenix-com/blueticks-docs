// What the Billing page shows, decided from what the account lookup returned. Pure, so every case is tested.
export type PlanInterval = 'Monthly' | 'Yearly';
export type PlanSize = 1 | 3 | 10;
export interface OwnedPlan { n: PlanSize; interval: PlanInterval; /** Unix seconds: a cancelled plan that still runs, until then. */ endsAt?: number }

/** One subscription of the account, as the backend reports it (new optional field). */
export interface OwnedSubscription { status: string; itemPriceIds: string[]; endsAt: number | null; overdue: boolean; live: boolean }

/** What loadBilling() hands over: the account's subscription items and whether a payment is overdue, or a failure. */
export type BillingLookup =
  | { status: 'loaded'; itemPriceIds: readonly string[]; overdue: boolean; /** Present when the backend sends every subscription. */ subscriptions?: readonly OwnedSubscription[] }
  | { status: 'failed' };

export type BillingView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'choose' }
  | { kind: 'owned'; plans: OwnedPlan[]; overdue: boolean };

function isRecord(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null; }

/** Checks the backend's `subscriptions` field. Anything malformed gives null, so the caller falls back to the item ids. */
export function parseSubscriptions(raw: unknown): OwnedSubscription[] | null {
  if (!Array.isArray(raw)) return null;
  const out: OwnedSubscription[] = [];
  for (const r of raw) {
    if (!isRecord(r) || typeof r.status !== 'string' || typeof r.live !== 'boolean' || typeof r.overdue !== 'boolean') return null;
    const ids = r.itemPriceIds;
    if (!Array.isArray(ids) || !ids.every((x): x is string => typeof x === 'string')) return null;
    const endsAt = typeof r.endsAt === 'number' && Number.isFinite(r.endsAt) ? r.endsAt : null;
    out.push({ status: r.status, itemPriceIds: ids, endsAt, overdue: r.overdue, live: r.live });
  }
  return out;
}

const ITEM = /^API-USD-(Monthly|Yearly)-N(1|3|10)$/;

export function parseOwnedPlans(itemPriceIds: readonly string[]): OwnedPlan[] {
  const out: OwnedPlan[] = [];
  for (const id of itemPriceIds) {
    const m = ITEM.exec(id);
    if (!m) continue;
    const interval: PlanInterval = m[1] === 'Yearly' ? 'Yearly' : 'Monthly';
    const n: PlanSize = m[2] === '10' ? 10 : m[2] === '3' ? 3 : 1;
    out.push({ n, interval });
  }
  return out;
}

/** null = the lookup has not answered yet. A failed lookup is never "choose": a customer who cannot be told their plan must not buy one. */
export function billingView(lookup: BillingLookup | null): BillingView {
  if (lookup === null) return { kind: 'loading' };
  if (lookup.status === 'failed') return { kind: 'error' };
  const subs = lookup.subscriptions;
  if (subs) {
    // Every live subscription counts, not only the newest: an older live plan must never be offered a second one.
    const plans: OwnedPlan[] = [];
    let overdue = false;
    for (const sub of subs) {
      if (!sub.live) continue;
      const found = parseOwnedPlans(sub.itemPriceIds);
      if (found.length > 0 && sub.overdue) overdue = true;
      for (const p of found) plans.push(sub.status === 'non_renewing' && sub.endsAt !== null ? { ...p, endsAt: sub.endsAt } : p);
    }
    return plans.length === 0 ? { kind: 'choose' } : { kind: 'owned', plans, overdue };
  }
  const plans = parseOwnedPlans(lookup.itemPriceIds);
  return plans.length === 0 ? { kind: 'choose' } : { kind: 'owned', plans, overdue: lookup.overdue };
}
