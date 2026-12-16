'use client';
import { useCallback, useEffect, useState } from 'react';
import { toE164Input } from '@/lib/console/phone';
import { addNumber, getNumber, listNumbers, type NumberRow } from '@/lib/console/api';
import { POLL_FAILS_BEFORE_NOTICE, applyPoll, formatLeft, linkCodeView, nextShownCodes, type ShownCodes } from '@/lib/console/link-code';
import { Button, Card, ErrorLine, Field, Shell, useGuard, useSubmit } from './ui';

const POLL_MS = 3000;
const LINKING = new Set(['starting', 'qr', 'pairing_code', 'syncing']);

export function NumbersPage() {
  const ok = useGuard();
  const [rows, setRows] = useState<NumberRow[]>([]);
  const [method, setMethod] = useState<'qr' | 'pairing_code'>('pairing_code');
  const [phone, setPhone] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  // #1253: the code each Number last showed (to say when it was replaced) and a 1 s clock for the countdown.
  const [shown, setShown] = useState<ShownCodes>({});
  const [now, setNow] = useState(() => Date.now());
  const [failStreak, setFailStreak] = useState(0);
  useEffect(() => { setShown((prev) => nextShownCodes(prev, rows)); }, [rows]);
  const counting = rows.some((r) => r.status === 'pairing_code' || shown[r.id] !== undefined);
  useEffect(() => {
    if (!counting) return undefined;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [counting]);
  const reload = useCallback(async () => {
    try { setRows(await listNumbers()); setLoadError(null); } catch (e) { setLoadError(e instanceof Error ? e.message : 'Could not load Numbers'); }
  }, []);
  useEffect(() => { if (ok) void reload(); }, [ok, reload]);
  const linkingIds = rows.filter((r) => LINKING.has(r.status)).map((r) => r.id).join(',');
  useEffect(() => {
    if (!linkingIds) return undefined;
    // #1253: each Number on its own; a failed request must not freeze the others or hide behind a catch.
    let streak = 0;
    let live = true;
    const t = window.setInterval(() => {
      void Promise.allSettled(linkingIds.split(',').map(getNumber)).then((results) => {
        if (!live) return;
        streak = applyPoll([], results, streak).failStreak;
        setFailStreak(streak);
        setRows((cur) => applyPoll(cur, results, 0).rows);
      });
    }, POLL_MS);
    // Nothing left to poll (or a new set): the "can't refresh" line must not outlive the polling.
    return () => { live = false; window.clearInterval(t); setFailStreak(0); };
  }, [linkingIds]);
  const add = useSubmit(async () => {
    await addNumber(method, toE164Input(phone) || undefined);
    await reload();
  });
  if (!ok) return null;
  return (
    <Shell signedIn>
      <Card title="Add a Number">
        <form onSubmit={add.submit}>
          <div className="mb-3 flex gap-2 text-sm" role="group" aria-label="Link method">
            {([['pairing_code', 'Pairing code'], ['qr', 'QR code']] as const).map(([m, label]) => (
              <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className="rounded-lg border px-3 py-1" style={{ borderColor: method === m ? 'var(--bt-blue)' : 'var(--d-border-2)' }}>{label}</button>
            ))}
          </div>
          <Field label={method === 'pairing_code' ? 'Phone number (E.164)' : 'Phone number (optional)'} type="tel" inputMode="tel" placeholder="+14155550123" required={method === 'pairing_code'} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <ErrorLine message={add.error} />
          <Button type="submit" disabled={add.busy}>Add Number</Button>
        </form>
      </Card>
      <Card title="Your Numbers">
        <ErrorLine message={loadError} />
        {failStreak >= POLL_FAILS_BEFORE_NOTICE && <p className="text-sm" style={{ color: 'var(--d-ink-3)' }} role="status">Can&apos;t refresh right now, retrying…</p>}
        {rows.length === 0 ? <p className="text-sm" style={{ color: 'var(--d-ink-3)' }}>No Numbers yet.</p> : rows.map((n) => (
          <div key={n.id} className="border-b py-3 text-sm last:border-0" style={{ borderColor: 'var(--d-border)' }}>
            <div className="flex flex-wrap gap-x-3"><span className="font-medium">{n.phoneNumber ?? 'Linking…'}</span><span style={{ color: 'var(--d-ink-3)' }}>{n.status.replace('_', ' ')}</span></div>
            <LinkCode view={linkCodeView(n, shown[n.id], now)} />
            {n.status === 'qr' && n.qr && shown[n.id] === undefined && (
              <p className="mt-2 break-all" style={{ color: 'var(--d-ink-3)' }}>Scan the QR from WhatsApp → Linked devices. <QrImage payload={n.qr} /></p>
            )}
            {n.status === 'link_failed' && <p className="mt-2" style={{ color: 'var(--bt-pink)' }}>{n.linkError ?? 'Linking failed. Add the Number again.'}</p>}
          </div>
        ))}
      </Card>
    </Shell>
  );
}

function LinkCode({ view }: { view: ReturnType<typeof linkCodeView> }) {
  if (view === null) return null;
  if (view.kind === 'waiting') return <p className="mt-2" style={{ color: 'var(--d-ink-3)' }}>Getting a new code… An earlier code no longer works.</p>;
  return (
    <div className="mt-2">
      {view.replaced && <p className="mb-1 font-medium" style={{ color: 'var(--bt-blue)' }}>New code. The previous code no longer works, type this one.</p>}
      <p>On the phone: WhatsApp → Linked devices → Link with phone number, then type <code className="rounded px-2 py-1 text-lg tracking-widest" style={{ background: 'var(--d-bg)' }}>{view.code}</code></p>
      {view.secondsLeft !== null && (
        <p className="mt-1" style={{ color: 'var(--d-ink-3)' }} aria-live="polite">
          {view.secondsLeft > 0 ? `Valid for ${formatLeft(view.secondsLeft)}. A new code appears here when it runs out.` : 'This code is running out. A new code appears here in a moment.'}
        </p>
      )}
    </div>
  );
}

function QrImage({ payload }: { payload: string }) {
  // The payload is a WhatsApp QR string; render it with a client-side generator loaded on demand.
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void import('qrcode').then((m) => m.toDataURL(payload, { margin: 1, width: 240 })).then((u) => { if (live) setSrc(u); }).catch(() => undefined);
    return () => { live = false; };
  }, [payload]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="QR code to link WhatsApp" width={240} height={240} className="mt-2 rounded-lg bg-white p-2" /> : null;
}
