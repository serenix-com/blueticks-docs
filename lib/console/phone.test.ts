import { describe, expect, it } from 'vitest';
import { toE164Input } from './phone';

describe('toE164Input', () => {
  it('adds the + to a bare number', () => { expect(toE164Input('35797418529')).toBe('+35797418529'); });
  it('strips spaces and dashes', () => { expect(toE164Input(' +357 97-418529 ')).toBe('+35797418529'); expect(toE164Input('357 97 418529')).toBe('+35797418529'); });
  it('leaves a leading-zero local number alone (not guessable)', () => { expect(toE164Input('0544325389')).toBe('0544325389'); });
  it('keeps empty empty', () => { expect(toE164Input('  ')).toBe(''); });
});
