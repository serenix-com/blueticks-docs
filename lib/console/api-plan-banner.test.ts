import { describe, expect, it } from 'vitest';
import { API_PLANS } from './api';
import { bannerContent, cheapestMonthly } from './api-plan-banner';

describe('API plan banner copy', () => {
  it('quotes the cheapest plan from the table the billing page sells from', () => {
    expect(cheapestMonthly()).toBe(Math.min(...API_PLANS.map((p) => p.monthly)));
    expect(bannerContent('signed_out', 'docs').line).toContain(`From $${cheapestMonthly()} a month for one number`);
  });
  it('sends a signed-out visitor to signup and a signed-in one to billing', () => {
    expect(bannerContent('signed_out', 'docs')).toMatchObject({ href: '/console/signup', cta: 'Get an API key' });
    expect(bannerContent('signed_in', 'console')).toMatchObject({ href: '/console/billing', cta: 'See API plans' });
  });
  it('tags the surface so the tracker reports where the click came from', () => {
    expect(bannerContent('signed_out', 'docs').location).toBe('docs_banner');
    expect(bannerContent('signed_in', 'console').location).toBe('console_banner');
  });
});
