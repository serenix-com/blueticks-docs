import { describe, expect, it } from 'vitest';
import { toE164Input } from './phone';

describe('toE164Input', () => {
  it('adds the + to a bare number', () => { expect(toE164Input('14155550123')).toBe('+14155550123'); });
  it('strips spaces and dashes', () => { expect(toE164Input(' +1 415-555 0123 ')).toBe('+14155550123'); expect(toE164Input('1 415 555 0123')).toBe('+14155550123'); });
  it('leaves a leading-zero local number alone (not guessable)', () => { expect(toE164Input('0100000000')).toBe('0100000000'); });
  it('keeps empty empty', () => { expect(toE164Input('  ')).toBe(''); });
});
