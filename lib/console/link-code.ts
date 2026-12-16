// #1253: what the console shows for a Number's WhatsApp link code: the code the server returned, the time left
// counted down, and a note when it replaced an earlier code (the old one no longer works).
import type { NumberRow } from './api';

// Whether a code is shown follows the server (the backend never returns an expired code, BE#3643). The browser
// clock only drives the countdown text: a customer whose clock runs fast must still see a live code.
export type LinkCodeView =
  | { kind: 'code'; code: string; secondsLeft: number | null; replaced: boolean }
  | { kind: 'waiting' };

/** Per Number: the last code the console showed, and whether it replaced an earlier one. */
export type ShownCodes = Readonly<Record<string, { code: string; replaced: boolean }>>;

export function linkCodeView(row: NumberRow, replaced: boolean, nowMs: number): LinkCodeView | null {
  if (row.status !== 'pairing_code') return null;
  if (!row.pairingCode) return { kind: 'waiting' };
  const expiresAt = row.expiresAt === null ? Number.NaN : Date.parse(row.expiresAt);
  const secondsLeft = Number.isFinite(expiresAt) ? Math.max(0, Math.floor((expiresAt - nowMs) / 1000)) : null;
  return { kind: 'code', code: row.pairingCode, secondsLeft, replaced };
}

/** Folds fresh rows into the shown-code record; returns the same object when nothing changed. */
export function nextShownCodes(prev: ShownCodes, rows: readonly NumberRow[]): ShownCodes {
  const next: Record<string, { code: string; replaced: boolean }> = {};
  let changed = false;
  for (const r of rows) {
    if (r.status !== 'pairing_code') continue;
    const before = prev[r.id];
    if (!r.pairingCode || (before && before.code === r.pairingCode)) {
      if (before) next[r.id] = before;
      continue;
    }
    next[r.id] = { code: r.pairingCode, replaced: before !== undefined };
    changed = true;
  }
  if (!changed && Object.keys(next).length === Object.keys(prev).length) return prev;
  return next;
}

export function formatLeft(seconds: number): string {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
