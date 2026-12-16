import { describe, expect, it } from 'vitest';
import { formatLeft, linkCodeView, nextShownCodes } from './link-code';
import type { NumberRow } from './api';

// #1253: the real 6b21ace7 timeline. Code 1 expired 21:14:19.672; code 2 landed 21:14:49.810.
const T_EXPIRY_1 = Date.parse('2026-12-15T21:14:19.672Z');
const row = (over: Partial<NumberRow>): NumberRow => ({ id: 'n1', phoneNumber: '+35797418529', status: 'pairing_code', qr: null, pairingCode: 'AAAA-1111', expiresAt: new Date(T_EXPIRY_1).toISOString(), linkError: null, ...over });

describe('linkCodeView', () => {
  it('shows a live code with the seconds left', () => {
    expect(linkCodeView(row({}), false, T_EXPIRY_1 - 90_500)).toEqual({ kind: 'code', code: 'AAAA-1111', secondsLeft: 90, replaced: false });
  });
  it('at or past its expiry by the browser clock the code stays, counted down to 0:00 (the server decides when it goes)', () => {
    expect(linkCodeView(row({}), false, T_EXPIRY_1)).toEqual({ kind: 'code', code: 'AAAA-1111', secondsLeft: 0, replaced: false });
    expect(linkCodeView(row({}), false, T_EXPIRY_1 + 30_000)).toMatchObject({ kind: 'code', secondsLeft: 0 });
  });
  it('a browser clock 5 minutes fast still shows a live code', () => {
    expect(linkCodeView(row({}), false, T_EXPIRY_1 - 120_000 + 300_000)).toMatchObject({ kind: 'code', code: 'AAAA-1111' });
  });
  it('a pairing_code Number with no code yet reads "waiting"', () => {
    expect(linkCodeView(row({ pairingCode: null, expiresAt: null }), false, T_EXPIRY_1)).toEqual({ kind: 'waiting' });
  });
  it('a code with no expiry (older backend) is shown without a countdown', () => {
    expect(linkCodeView(row({ expiresAt: null }), false, T_EXPIRY_1)).toEqual({ kind: 'code', code: 'AAAA-1111', secondsLeft: null, replaced: false });
  });
  it('marks a replacement code', () => {
    expect(linkCodeView(row({ pairingCode: 'BBBB-2222', expiresAt: '2026-12-15T21:17:49.810Z' }), true, Date.parse('2026-12-15T21:14:50Z'))).toMatchObject({ kind: 'code', code: 'BBBB-2222', replaced: true });
  });
  it('nothing for other states', () => {
    expect(linkCodeView(row({ status: 'connected' }), false, 0)).toBeNull();
    expect(linkCodeView(row({ status: 'qr' }), false, 0)).toBeNull();
  });
});

describe('nextShownCodes', () => {
  it('flags a Number whose code changed since the console first showed one', () => {
    const first = nextShownCodes({}, [row({})]);
    expect(first).toEqual({ n1: { code: 'AAAA-1111', replaced: false } });
    const same = nextShownCodes(first, [row({})]);
    expect(same).toBe(first);
    const gap = nextShownCodes(first, [row({ pairingCode: null, expiresAt: null })]);
    expect(gap).toBe(first);
    const second = nextShownCodes(gap, [row({ pairingCode: 'BBBB-2222' })]);
    expect(second).toEqual({ n1: { code: 'BBBB-2222', replaced: true } });
  });
  it('forgets Numbers that left the linking state', () => {
    expect(nextShownCodes({ n1: { code: 'AAAA-1111', replaced: false } }, [row({ status: 'connected', pairingCode: null })])).toEqual({});
  });
});

describe('formatLeft', () => {
  it('m:ss', () => {
    expect(formatLeft(179)).toBe('2:59');
    expect(formatLeft(5)).toBe('0:05');
  });
});
