// #1253: what the console shows for a Number's WhatsApp link code. A code past its expiry is never shown, the
// time left is counted down, and a code that replaced an earlier one says so (the old one no longer works).
import type { NumberRow } from './api';

export type LinkCodeView =
  | { kind: 'code'; code: string; secondsLeft: number | null; replaced: boolean }
  | { kind: 'waiting' };

/** Per Number: the last code the console showed, and whether it replaced an earlier one. */
export type ShownCodes = Readonly<Record<string, { code: string; replaced: boolean }>>;

export function linkCodeView(row: NumberRow, replaced: boolean, nowMs: number): LinkCodeView | null {
  if (row.status !== 'pairing_code') return null;
  if (!row.pairingCode) return { kind: 'waiting' };
  if (row.expiresAt === null) return { kind: 'code', code: row.pairingCode, secondsLeft: null, replaced };
  const expiresAt = Date.parse(row.expiresAt);
  if (!Number.isFinite(expiresAt)) return { kind: 'code', code: row.pairingCode, secondsLeft: null, replaced };
  if (expiresAt <= nowMs) return { kind: 'waiting' };
  return { kind: 'code', code: row.pairingCode, secondsLeft: Math.floor((expiresAt - nowMs) / 1000), replaced };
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
