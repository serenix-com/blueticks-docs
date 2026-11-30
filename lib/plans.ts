/**
 * Blueticks API plans (op-approved 2026-11-29, MRD section 6).
 *
 * Everything here is gated by NEXT_PUBLIC_API_PLANS_ENABLED. It is OFF by
 * default, so merging this does not publish prices: the /pricing route 404s,
 * stays out of the sitemap and out of the nav until the flag is "true".
 */
export const API_PLANS_ENABLED = process.env.NEXT_PUBLIC_API_PLANS_ENABLED === 'true';

/** Replace with the real hosted-checkout URL when the Chargebee items exist. */
export const API_CHECKOUT_URL = '{{API_CHECKOUT_URL}}';

export interface ApiPlan {
  id: 'n1' | 'n3' | 'n10';
  name: string;
  numbers: number;
  monthly: number;
  yearly: number;
  /** Per number per month, billed monthly. */
  perNumberMonthly: string;
  /** Per number per month, billed yearly. */
  perNumberYearly: string;
  highlight?: boolean;
}

export const API_PLANS: readonly ApiPlan[] = [
  { id: 'n1', name: '1 number', numbers: 1, monthly: 15, yearly: 144, perNumberMonthly: '$15', perNumberYearly: '$12' },
  { id: 'n3', name: '3 numbers', numbers: 3, monthly: 39, yearly: 374, perNumberMonthly: '$13', perNumberYearly: '$10.40', highlight: true },
  { id: 'n10', name: '10 numbers', numbers: 10, monthly: 99, yearly: 950, perNumberMonthly: '$9.90', perNumberYearly: '$7.92' },
];

export const PLAN_FEATURES: readonly string[] = [
  'A cloud WhatsApp number that runs 24/7, linked to your own WhatsApp',
  'REST API and SDKs for Python, Node.js, PHP, Ruby and Go',
  'Webhooks for incoming messages, delivery and status events',
  'Claude connector (MCP) included',
];

export const TRIAL_TERMS =
  '7-day free trial, no card. 1 number, up to 3 chats. Upgrade and the chat limit lifts right away.';

/**
 * Per-key limits, per minute, identical on every paid plan.
 * Source: whatsapp-scheduler-backend (prod) src/services/api/v1/chats/chats.service.ts
 * (read 120, write 60, received-media download 30) and scheduled-messages.service.ts (send 60,
 * status reads 600).
 */
export const RATE_LIMITS: readonly { label: string; perMinute: number }[] = [
  { label: 'Send a message', perMinute: 60 },
  { label: 'Read chats and contacts', perMinute: 120 },
  { label: 'Check a message status', perMinute: 600 },
  { label: 'Download received media', perMinute: 30 },
];
