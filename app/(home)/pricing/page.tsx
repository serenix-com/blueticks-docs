import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  API_CHECKOUT_URL,
  API_PLANS,
  API_PLANS_ENABLED,
  PLAN_FEATURES,
  RATE_LIMITS,
  TRIAL_TERMS,
} from '@/lib/plans';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'A WhatsApp number your code can talk to. Cloud, 24/7, from $15 a month. REST API, webhooks and a Claude connector included.',
  alternates: { canonical: '/pricing' },
};

export default function PricingPage() {
  // Not live yet: the route does not exist until the flag is turned on.
  if (!API_PLANS_ENABLED) notFound();

  return (
    <main style={{ background: 'var(--d-bg)', color: 'var(--d-ink)', padding: '64px 0 96px' }}>
      <div className="mx-auto" style={{ width: 'min(1100px, 100% - 48px)' }}>
        <h1
          style={{
            fontSize: 'clamp(32px, 4.5vw, 52px)',
            fontWeight: 650,
            lineHeight: 1.05,
            letterSpacing: '-0.03em',
            textWrap: 'balance',
          }}
        >
          A WhatsApp number your code can talk to.
        </h1>
        <p style={{ marginTop: 14, fontSize: 18, lineHeight: 1.55, color: 'var(--d-ink-3)', maxWidth: 640 }}>
          Cloud, 24/7, from $15. Pick how many numbers you need. Yearly is 20% off.
        </p>

        <div
          style={{
            marginTop: 40,
            display: 'grid',
            gap: 16,
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          }}
        >
          {API_PLANS.map((plan) => (
            <section
              key={plan.id}
              aria-label={plan.name}
              className="rounded-[14px] border"
              style={{
                background: 'var(--d-bg-1)',
                borderColor: plan.highlight ? 'rgba(37,211,102,.5)' : 'var(--d-border)',
                padding: '26px 22px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 600 }}>{plan.name}</h2>
              <p style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1 }}>
                ${plan.monthly}
                <span style={{ fontSize: 15, fontWeight: 400, color: 'var(--d-ink-3)' }}> / month</span>
              </p>
              <p style={{ fontSize: 14, color: 'var(--d-ink-3)' }}>
                {plan.perNumberMonthly} per number a month
              </p>
              <p style={{ fontSize: 14, color: 'var(--d-ink-2)' }}>
                Or ${plan.yearly} a year ({plan.perNumberYearly} per number a month)
              </p>
              <a
                href={API_CHECKOUT_URL}
                className="bt-btn bt-btn-accent"
                style={{ marginTop: 'auto', justifyContent: 'center' }}
              >
                Start free trial
              </a>
            </section>
          ))}
        </div>

        <p style={{ marginTop: 16, fontSize: 14, color: 'var(--d-ink-3)' }}>{TRIAL_TERMS}</p>

        <h2 style={{ marginTop: 56, fontSize: 22, fontWeight: 650 }}>Every plan includes</h2>
        <ul style={{ marginTop: 14, paddingLeft: 20, lineHeight: 1.8, color: 'var(--d-ink-2)', listStyle: 'disc' }}>
          {PLAN_FEATURES.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>

        <h2 style={{ marginTop: 48, fontSize: 22, fontWeight: 650 }}>Rate limits</h2>
        <p style={{ marginTop: 8, fontSize: 14, color: 'var(--d-ink-3)' }}>
          Per API key, per minute. The same on every plan.
        </p>
        <table style={{ marginTop: 12, borderCollapse: 'collapse', fontSize: 14, minWidth: 280 }}>
          <tbody>
            {RATE_LIMITS.map((r) => (
              <tr key={r.label} style={{ borderTop: '1px solid var(--d-border)' }}>
                <td style={{ padding: '8px 24px 8px 0', color: 'var(--d-ink-2)' }}>{r.label}</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)' }}>{r.perMinute} / min</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 style={{ marginTop: 48, fontSize: 22, fontWeight: 650 }}>Good to know</h2>
        <p style={{ marginTop: 10, fontSize: 15, lineHeight: 1.6, color: 'var(--d-ink-3)', maxWidth: 680 }}>
          This is not the official WhatsApp Business API. Your number is a cloud device linked to your own
          WhatsApp account, the same way WhatsApp Web is. Message people who expect to hear from you.
        </p>
      </div>
    </main>
  );
}
