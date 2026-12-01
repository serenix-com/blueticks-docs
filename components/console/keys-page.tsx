'use client';
import { useCallback, useEffect, useState } from 'react';
import { createKey, listKeys, revokeKey, type ApiKeyRow } from '@/lib/console/api';
import { Button, Card, CopyButton, EmptyState, ErrorLine, Field, PageTitle, Shell, useGuard, useSubmit } from './ui';

export function KeysPage() {
  const ok = useGuard();
  const [rows, setRows] = useState<ApiKeyRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { setRows(await listKeys()); setLoadError(null); } catch (e) { setLoadError(e instanceof Error ? e.message : 'Could not load keys'); }
    setLoaded(true);
  }, []);
  useEffect(() => { if (ok) void reload(); }, [ok, reload]);
  const create = useSubmit(async () => {
    const { fullKey } = await createKey(name.trim() || 'My key');
    setFresh(fullKey);
    setName('');
    setCreating(false);
    await reload();
  });
  const revoke = useSubmit(async () => {
    if (confirming) await revokeKey(confirming);
    setConfirming(null);
    await reload();
  });
  if (!ok) return null;
  const live = rows.filter((r) => !r.revoked);
  const newKeyButton = <Button type="button" onClick={() => { setCreating(true); setFresh(null); }}>Create key</Button>;
  return (
    <Shell signedIn>
      <PageTitle title="API keys" subtitle="Keys authenticate your requests. Keep them secret." />
      {fresh && (
        <Card title="Your new key">
          <p className="mb-2 text-sm" style={{ color: 'var(--bt-amber)' }}>Copy it now. It is shown once.</p>
          <div className="flex flex-wrap items-center gap-3">
            <code className="min-w-0 flex-1 break-all rounded-lg p-3 text-sm" style={{ background: 'var(--d-bg)' }}>{fresh}</code>
            <CopyButton value={fresh} label="Copy key" />
          </div>
        </Card>
      )}
      {creating && (
        <Card title="Create a key">
          <form onSubmit={create.submit}>
            <Field label="Name" value={name} placeholder="Production" hint="Helps you tell keys apart later." onChange={(e) => setName(e.target.value)} />
            <ErrorLine message={create.error} />
            <div className="flex gap-2">
              <Button type="submit" disabled={create.busy}>{create.busy ? 'Creating…' : 'Create key'}</Button>
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}
      <Card title="Your keys" action={live.length > 0 && !creating ? newKeyButton : undefined}>
        <ErrorLine message={loadError} />
        <ErrorLine message={revoke.error} />
        {loaded && live.length === 0 && !loadError ? (
          <EmptyState title="No keys yet" body="Create a key to make your first API request." action={creating ? undefined : newKeyButton} />
        ) : (
          <ul className="divide-y" style={{ borderColor: 'var(--d-border)' }}>
            {live.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm" style={{ borderColor: 'var(--d-border)' }}>
                <span className="font-medium">{k.name}</span>
                <code style={{ color: 'var(--d-ink-3)' }}>{k.keyPrefix}…</code>
                <span className="text-xs" style={{ color: 'var(--d-ink-4)' }}>created {k.createdAt.slice(0, 10)}</span>
                <span className="text-xs" style={{ color: 'var(--d-ink-4)' }}>{k.lastUsedAt ? `used ${k.lastUsedAt.slice(0, 10)}` : 'never used'}</span>
                <span className="ml-auto flex items-center gap-2">
                  {confirming === k.id ? (
                    <>
                      <span style={{ color: 'var(--d-ink-3)' }}>Revoke this key?</span>
                      <button type="button" className="underline" style={{ color: 'var(--bt-pink)' }} disabled={revoke.busy} onClick={() => { void revoke.submit(); }}>Yes, revoke</button>
                      <button type="button" className="underline" style={{ color: 'var(--d-ink-3)' }} onClick={() => setConfirming(null)}>Cancel</button>
                    </>
                  ) : (
                    <button type="button" className="underline" style={{ color: 'var(--bt-pink)' }} onClick={() => setConfirming(k.id)}>Revoke</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Shell>
  );
}
