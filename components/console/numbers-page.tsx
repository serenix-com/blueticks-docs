'use client';
import { useCallback, useEffect, useState } from 'react';
import { addNumber, getNumber, listNumbers, type NumberRow } from '@/lib/console/api';
import { Button, Card, CopyButton, EmptyState, ErrorLine, Field, PageTitle, Shell, StatusChip, useGuard, useSubmit, type Tone } from './ui';

const POLL_MS = 3000;
const LINKING = new Set(['starting', 'qr', 'pairing_code', 'syncing']);
const BAD = new Set(['link_failed', 'removed', 'disconnected', 'offline']);

function toneOf(status: string): Tone {
  if (status === 'connected') return 'good';
  if (BAD.has(status)) return 'bad';
  return LINKING.has(status) || status === 'reconnecting' ? 'warn' : 'neutral';
}

export function NumbersPage() {
  const ok = useGuard();
  const [rows, setRows] = useState<NumberRow[]>([]);
  const [method, setMethod] = useState<'qr' | 'pairing_code'>('pairing_code');
  const [phone, setPhone] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { setRows(await listNumbers()); setLoadError(null); } catch (e) { setLoadError(e instanceof Error ? e.message : 'Could not load Numbers'); }
    setLoaded(true);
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
    await addNumber(method, method === 'pairing_code' ? phone.trim() : phone.trim() || undefined);
    await reload();
  });
  if (!ok) return null;
  return (
    <Shell signedIn>
      <PageTitle title="Numbers" subtitle="Each Number is a WhatsApp account your API sends from." />
      <Card title="Add a Number">
        <form onSubmit={add.submit}>
          <div className="mb-4 inline-flex rounded-lg border p-1 text-sm" role="group" aria-label="Link method" style={{ borderColor: 'var(--d-border-2)' }}>
            {([['pairing_code', 'Pairing code'], ['qr', 'QR code']] as const).map(([m, label]) => (
              <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className="min-h-9 rounded-md px-4" style={{ background: method === m ? 'var(--bt-blue)' : 'transparent', color: method === m ? '#fff' : 'var(--d-ink-3)' }}>{label}</button>
            ))}
          </div>
          <Field label={method === 'pairing_code' ? 'Phone number' : 'Phone number (optional)'} hint="International format, e.g. +14155550123" type="tel" inputMode="tel" placeholder="+14155550123" required={method === 'pairing_code'} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <ErrorLine message={add.error} />
          <Button type="submit" disabled={add.busy}>{add.busy ? 'Adding…' : 'Add Number'}</Button>
        </form>
      </Card>
      <Card title="Your Numbers">
        <ErrorLine message={loadError} />
        {loaded && rows.length === 0 && !loadError ? (
          <EmptyState title="No Numbers yet" body="Add your first Number above, then link it from WhatsApp on the phone." />
        ) : rows.map((n) => (
          <div key={n.id} className="border-b py-4 text-sm last:border-0" style={{ borderColor: 'var(--d-border)' }}>
            <div className="flex flex-wrap items-center gap-3"><span className="font-medium">{n.phoneNumber ?? 'Linking…'}</span><StatusChip tone={toneOf(n.status)}>{n.status.replace('_', ' ')}</StatusChip></div>
            {n.status === 'pairing_code' && n.pairingCode && (
              <div className="mt-3">
                <ol className="mb-3 list-decimal space-y-1 pl-5" style={{ color: 'var(--d-ink-3)' }}>
                  <li>On the phone, open WhatsApp → Linked devices.</li>
                  <li>Tap Link with phone number.</li>
                  <li>Type this code:</li>
                </ol>
                <div className="flex flex-wrap items-center gap-3">
                  <code className="rounded-lg px-4 py-2 text-2xl font-semibold tracking-[0.3em]" style={{ background: 'var(--d-bg)' }}>{n.pairingCode}</code>
                  <CopyButton value={n.pairingCode} />
                </div>
              </div>
            )}
            {n.status === 'qr' && n.qr && (
              <p className="mt-3" style={{ color: 'var(--d-ink-3)' }}>Scan the QR from WhatsApp → Linked devices. <QrImage payload={n.qr} /></p>
            )}
            {n.status === 'link_failed' && <p className="mt-3" style={{ color: 'var(--bt-pink)' }}>{n.linkError ?? 'Linking failed. Add the Number again.'}</p>}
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
