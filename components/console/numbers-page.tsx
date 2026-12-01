'use client';
import { useCallback, useEffect, useState } from 'react';
import { toE164Input } from '@/lib/console/phone';
import { addNumber, getNumber, listNumbers, type NumberRow } from '@/lib/console/api';
import { Button, Card, ErrorLine, Field, Shell, useGuard, useSubmit } from './ui';

const POLL_MS = 3000;
const LINKING = new Set(['starting', 'qr', 'pairing_code', 'syncing']);

export function NumbersPage() {
  const ok = useGuard();
  const [rows, setRows] = useState<NumberRow[]>([]);
  const [method, setMethod] = useState<'qr' | 'pairing_code'>('pairing_code');
  const [phone, setPhone] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { setRows(await listNumbers()); setLoadError(null); } catch (e) { setLoadError(e instanceof Error ? e.message : 'Could not load Numbers'); }
  }, []);
  useEffect(() => { if (ok) void reload(); }, [ok, reload]);
  const linkingIds = rows.filter((r) => LINKING.has(r.status)).map((r) => r.id).join(',');
  useEffect(() => {
    if (!linkingIds) return undefined;
    const t = window.setInterval(() => {
      void Promise.all(linkingIds.split(',').map(getNumber)).then((fresh) => {
        setRows((cur) => cur.map((r) => fresh.find((f) => f.id === r.id) ?? r));
      }).catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(t);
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
        {rows.length === 0 ? <p className="text-sm" style={{ color: 'var(--d-ink-3)' }}>No Numbers yet.</p> : rows.map((n) => (
          <div key={n.id} className="border-b py-3 text-sm last:border-0" style={{ borderColor: 'var(--d-border)' }}>
            <div className="flex flex-wrap gap-x-3"><span className="font-medium">{n.phoneNumber ?? 'Linking…'}</span><span style={{ color: 'var(--d-ink-3)' }}>{n.status.replace('_', ' ')}</span></div>
            {n.status === 'pairing_code' && n.pairingCode && (
              <p className="mt-2">On the phone: WhatsApp → Linked devices → Link with phone number, then type <code className="rounded px-2 py-1 text-lg tracking-widest" style={{ background: 'var(--d-bg)' }}>{n.pairingCode}</code></p>
            )}
            {n.status === 'qr' && n.qr && (
              <p className="mt-2 break-all" style={{ color: 'var(--d-ink-3)' }}>Scan the QR from WhatsApp → Linked devices. <QrImage payload={n.qr} /></p>
            )}
            {n.status === 'link_failed' && <p className="mt-2" style={{ color: 'var(--bt-pink)' }}>{n.linkError ?? 'Linking failed. Add the Number again.'}</p>}
          </div>
        ))}
      </Card>
    </Shell>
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
