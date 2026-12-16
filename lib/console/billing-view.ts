// What the Billing page shows, decided from what the account lookup returned. Pure, so every case is tested.
export type PlanInterval = 'Monthly' | 'Yearly';
export type PlanSize = 1 | 3 | 10;
export interface OwnedPlan { n: PlanSize; interval: PlanInterval }

/** What loadBilling() hands over: the account's subscription items and whether a payment is overdue, or a failure. */
export type BillingLookup =
  | { status: 'loaded'; itemPriceIds: readonly string[]; overdue: boolean }
  | { status: 'failed' };

export type BillingView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'choose' }
  | { kind: 'owned'; plans: OwnedPlan[]; overdue: boolean };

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
  const plans = parseOwnedPlans(lookup.itemPriceIds);
  return plans.length === 0 ? { kind: 'choose' } : { kind: 'owned', plans, overdue: lookup.overdue };
}
