import { describe, expect, it } from 'vitest';
import { API_PLANS } from './api';
import { perMonth } from './per-month';

describe('perMonth', () => {
  it('shows whole dollars without decimals', () => {
    expect(perMonth(144)).toBe('$12');
  });

  it('rounds to cents otherwise', () => {
    expect(perMonth(374)).toBe('$31.17');
    expect(perMonth(950)).toBe('$79.17');
  });

  it('every yearly plan is cheaper per month than its monthly price', () => {
    for (const p of API_PLANS) expect(p.yearly / 12).toBeLessThan(p.monthly);
  });
});
