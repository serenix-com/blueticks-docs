import { describe, expect, it } from 'vitest';
import { API_PLANS, API_PLANS_ENABLED } from '../lib/plans';
import { buildSitemapEntries } from '../lib/sitemap';

describe('API plans', () => {
  it('is off by default so nothing is published', () => {
    expect(API_PLANS_ENABLED).toBe(false);
  });

  it('matches the op-approved prices (MRD section 6)', () => {
    expect(API_PLANS.map((p) => [p.numbers, p.monthly, p.yearly])).toEqual([
      [1, 15, 144],
      [3, 39, 374],
      [10, 99, 950],
    ]);
  });

  it('yearly is 20% off, rounded down', () => {
    for (const p of API_PLANS) {
      expect(p.yearly).toBe(Math.floor(p.monthly * 12 * 0.8));
    }
  });
});

describe('sitemap extra paths', () => {
  it('adds extra paths only when given', () => {
    expect(buildSitemapEntries([]).map((e) => e.url)).toEqual(['https://dev.blueticks.co']);
    expect(buildSitemapEntries([], ['/pricing']).map((e) => e.url)).toContain('https://dev.blueticks.co/pricing');
  });
});
