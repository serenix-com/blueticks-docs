// #1253: what the console shows for a Number's WhatsApp link code: the code the server returned, the time left
// counted down, and a note when it replaced an earlier code (the old one no longer works).
import type { NumberRow } from './api';

// Whether a code is shown follows the server (the backend never returns an expired code, BE#3643). The browser
// clock only drives the countdown text: a customer whose clock runs fast must still see a live code.
export type LinkCodeView =
  | { kind: 'code'; code: string; secondsLeft: number | null; replaced: boolean }
  | { kind: 'waiting' };

/** Per Number: the last code the console showed, and whether it replaced an earlier one. */
export interface ShownCode { readonly code: string; readonly replaced: boolean }
export type ShownCodes = Readonly<Record<string, ShownCode>>;

/** Still linking: a Number in one of these keeps its last shown code (BE#3643 reads `starting`, or `qr` with a boot QR, between two codes). */
const KEEP = new Set(['starting', 'qr', 'pairing_code', 'syncing']);
const GAP = new Set(['starting', 'qr']);

/**
 * `prev`: what this Number last showed. A Number that showed a code and is now between codes (`starting`/`qr`, or
 * `pairing_code` without a code) reads "waiting" (not a QR); the next code is flagged as a replacement.
 */
export function linkCodeView(row: NumberRow, prev: ShownCode | undefined, nowMs: number): LinkCodeView | null {
  if (row.status === 'pairing_code' && row.pairingCode) {
    const replaced = prev !== undefined && (prev.code !== row.pairingCode || prev.replaced);
    const expiresAt = row.expiresAt === null ? Number.NaN : Date.parse(row.expiresAt);
    const secondsLeft = Number.isFinite(expiresAt) ? Math.max(0, Math.floor((expiresAt - nowMs) / 1000)) : null;
    return { kind: 'code', code: row.pairingCode, secondsLeft, replaced };
  }
  if (row.status === 'pairing_code') return { kind: 'waiting' };
  if (prev !== undefined && GAP.has(row.status)) return { kind: 'waiting' };
  return null;
}

/** Folds fresh rows into the shown-code record; returns the same object when nothing changed. */
export function nextShownCodes(prev: ShownCodes, rows: readonly NumberRow[]): ShownCodes {
  const next: Record<string, ShownCode> = {};
  let changed = false;
  for (const r of rows) {
    if (!KEEP.has(r.status)) continue;
    const before = prev[r.id];
    const fresh = r.status === 'pairing_code' ? r.pairingCode : null;
    if (!fresh || (before && before.code === fresh)) {
      if (before) next[r.id] = before;
      continue;
    }
    next[r.id] = { code: fresh, replaced: before !== undefined };
    changed = true;
  }
  if (!changed && Object.keys(next).length === Object.keys(prev).length) return prev;
  return next;
}

export function formatLeft(seconds: number): string {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** How many poll rounds in a row may fail before the page says it cannot refresh. */
export const POLL_FAILS_BEFORE_NOTICE = 3;

/**
 * One poll round: apply every Number that came back (one failed request must not freeze the others) and count
 * rounds in a row with a failure. The page shows a "cannot refresh" line once `failStreak` reaches the notice level.
 */
export function applyPoll(cur: readonly NumberRow[], results: readonly PromiseSettledResult<NumberRow>[], failStreak: number): { rows: NumberRow[]; failStreak: number } {
  const fresh = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const failed = results.some((r) => r.status === 'rejected');
  return { rows: cur.map((r) => fresh.find((f) => f.id === r.id) ?? r), failStreak: failed ? failStreak + 1 : 0 };
}
