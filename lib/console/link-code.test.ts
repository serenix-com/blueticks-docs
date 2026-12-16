import { describe, expect, it } from 'vitest';
import { POLL_FAILS_BEFORE_NOTICE, applyPoll, formatLeft, linkCodeView, nextShownCodes, type ShownCodes } from './link-code';
import type { NumberRow } from './api';

// Synthetic Number and times. Code A lives to T_A; code B arrives 30 s after that.
const T_A = Date.parse('2030-01-01T10:03:00.000Z');
const T_B = T_A + 30_000;
const ID = '000000000000000000000abc';
const row = (over: Partial<NumberRow>): NumberRow => ({ id: ID, phoneNumber: '+14155550123', status: 'pairing_code', qr: null, pairingCode: 'AAAA-1111', expiresAt: new Date(T_A).toISOString(), linkError: null, ...over });

/** Replays a sequence of poll results the way the page does and returns what it shows after each one. */
function replay(seq: { r: Partial<NumberRow>; at: number }[]) {
  let shown: ShownCodes = {};
  return seq.map(({ r, at }) => {
    const n = row(r);
    const view = linkCodeView(n, shown[n.id], at);
    shown = nextShownCodes(shown, [n]);
    return view;
  });
}

describe('linkCodeView', () => {
  it('shows a live code with the seconds left', () => {
    expect(linkCodeView(row({}), undefined, T_A - 90_500)).toEqual({ kind: 'code', code: 'AAAA-1111', secondsLeft: 90, replaced: false });
  });
  it('at or past its expiry by the browser clock the code stays, counted down to 0:00 (the server decides when it goes)', () => {
    expect(linkCodeView(row({}), undefined, T_A)).toEqual({ kind: 'code', code: 'AAAA-1111', secondsLeft: 0, replaced: false });
    expect(linkCodeView(row({}), undefined, T_A + 30_000)).toMatchObject({ kind: 'code', secondsLeft: 0 });
  });
  it('a browser clock 5 minutes fast still shows a live code', () => {
    expect(linkCodeView(row({}), undefined, T_A - 120_000 + 300_000)).toMatchObject({ kind: 'code', code: 'AAAA-1111' });
  });
  it('a code with no expiry (today\'s backend) is shown without a countdown', () => {
    expect(linkCodeView(row({ expiresAt: null }), undefined, T_A)).toEqual({ kind: 'code', code: 'AAAA-1111', secondsLeft: null, replaced: false });
  });
  it('a Number that never showed a code: starting/qr are not a code state', () => {
    expect(linkCodeView(row({ status: 'starting', pairingCode: null, expiresAt: null }), undefined, 0)).toBeNull();
    expect(linkCodeView(row({ status: 'qr', pairingCode: null, expiresAt: null, qr: 'q' }), undefined, 0)).toBeNull();
    expect(linkCodeView(row({ status: 'connected' }), undefined, 0)).toBeNull();
  });
});

describe('the backend sequence (BE#3643): pairing_code A, starting, pairing_code B', () => {
  it('keeps the Number through the gap, shows "waiting", then the new code with the note', () => {
    const views = replay([
      { r: {}, at: T_A - 60_000 },
      { r: { status: 'starting', pairingCode: null, expiresAt: null }, at: T_A + 3_000 },
      { r: { status: 'starting', pairingCode: null, expiresAt: null }, at: T_A + 27_000 },
      { r: { pairingCode: 'BBBB-2222', expiresAt: new Date(T_B + 180_000).toISOString() }, at: T_B + 1_000 },
      { r: { pairingCode: 'BBBB-2222', expiresAt: new Date(T_B + 180_000).toISOString() }, at: T_B + 4_000 },
    ]);
    expect(views.map((v) => v && (v.kind === 'code' ? `${v.code}${v.replaced ? ' (new)' : ''}` : v.kind))).toEqual([
      'AAAA-1111', 'waiting', 'waiting', 'BBBB-2222 (new)', 'BBBB-2222 (new)',
    ]);
  });
  it('a boot QR in the gap (status qr) also reads "waiting", not a QR', () => {
    const views = replay([
      { r: {}, at: T_A - 60_000 },
      { r: { status: 'qr', qr: 'boot-qr', pairingCode: null, expiresAt: null }, at: T_A + 3_000 },
    ]);
    expect(views[1]).toEqual({ kind: 'waiting' });
  });
  it('a Number that leaves the linking states is forgotten', () => {
    expect(nextShownCodes({ [ID]: { code: 'AAAA-1111', replaced: false } }, [row({ status: 'connected', pairingCode: null })])).toEqual({});
  });
});

describe('today\'s production sequence (no expires_at; status may briefly carry the old code)', () => {
  it('qr, pairing_code A, pairing_code A again, pairing_code B: B is marked new', () => {
    const views = replay([
      { r: { status: 'qr', qr: 'q', pairingCode: null, expiresAt: null }, at: 0 },
      { r: { expiresAt: null }, at: 1 },
      { r: { expiresAt: null }, at: 2 },
      { r: { pairingCode: 'BBBB-2222', expiresAt: null }, at: 3 },
    ]);
    expect(views.map((v) => v && (v.kind === 'code' ? `${v.code}${v.replaced ? ' (new)' : ''}/${String(v.secondsLeft)}` : v.kind))).toEqual([
      null, 'AAAA-1111/null', 'AAAA-1111/null', 'BBBB-2222 (new)/null',
    ]);
  });
});

describe('applyPoll', () => {
  const a = row({ id: 'a' });
  const b = row({ id: 'b' });
  it('applies the Numbers that came back when another poll failed', () => {
    const out = applyPoll([a, b], [{ status: 'rejected', reason: new Error('404') }, { status: 'fulfilled', value: { ...b, pairingCode: 'BBBB-2222' } }], 0);
    expect(out.rows.map((r) => r.pairingCode)).toEqual(['AAAA-1111', 'BBBB-2222']);
    expect(out.failStreak).toBe(1);
  });
  it('counts failing rounds in a row and resets on a clean round', () => {
    let streak = 0;
    for (let i = 0; i < POLL_FAILS_BEFORE_NOTICE; i++) streak = applyPoll([a], [{ status: 'rejected', reason: new Error('x') }], streak).failStreak;
    expect(streak).toBe(POLL_FAILS_BEFORE_NOTICE);
    expect(applyPoll([a], [{ status: 'fulfilled', value: a }], streak).failStreak).toBe(0);
  });
});

describe('formatLeft', () => {
  it('m:ss', () => {
    expect(formatLeft(179)).toBe('2:59');
    expect(formatLeft(5)).toBe('0:05');
  });
});
