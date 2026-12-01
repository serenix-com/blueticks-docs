import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Console | Blueticks API', robots: { index: false } };

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return <main className="min-h-screen" style={{ background: 'var(--d-bg)' }}>{children}</main>;
}
