'use client';
import { useCallback, useEffect, useState } from 'react';
import { createKey, listKeys, revokeKey, type ApiKeyRow } from '@/lib/console/api';
import { Button, Card, ErrorLine, Field, Shell, useGuard, useSubmit } from './ui';

export function KeysPage() {
  const ok = useGuard();
  const [rows, setRows] = useState<ApiKeyRow[]>([]);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { setRows(await listKeys()); setLoadError(null); } catch (e) { setLoadError(e instanceof Error ? e.message : 'Could not load keys'); }
  }, []);
  useEffect(() => { if (ok) void reload(); }, [ok, reload]);
  const create = useSubmit(async () => {
    const { fullKey } = await createKey(name.trim() || 'My key');
    setFresh(fullKey);
    setName('');
    await reload();
  });
  if (!ok) return null;
  const live = rows.filter((r) => !r.revoked);
  return (
    <Shell signedIn>
      <Card title="Create a key">
        <form onSubmit={create.submit}>
          <Field label="Name" value={name} placeholder="Production" onChange={(e) => setName(e.target.value)} />
          <ErrorLine message={create.error} />
          <Button type="submit" disabled={create.busy}>Create key</Button>
        </form>
        {fresh && (
          <div className="mt-4 text-sm">
            <p className="mb-1" style={{ color: 'var(--d-ink-3)' }}>Copy it now. It is shown once.</p>
            <code className="block break-all rounded-lg p-3" style={{ background: 'var(--d-bg)' }}>{fresh}</code>
          </div>
        )}
      </Card>
      <Card title="Your keys">
        <ErrorLine message={loadError} />
        {live.length === 0 ? <p className="text-sm" style={{ color: 'var(--d-ink-3)' }}>No keys yet.</p> : (
          <ul className="divide-y" style={{ borderColor: 'var(--d-border)' }}>
            {live.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="font-medium">{k.name}</span>
                <code style={{ color: 'var(--d-ink-3)' }}>{k.keyPrefix}…</code>
                <span className="ml-auto" style={{ color: 'var(--d-ink-4)' }}>{k.lastUsedAt ? `used ${k.lastUsedAt.slice(0, 10)}` : 'never used'}</span>
                <button type="button" className="underline" style={{ color: 'var(--bt-pink)' }} onClick={() => { void revokeKey(k.id).then(reload); }}>Revoke</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Shell>
  );
}
