import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { diagnosticsVisible } from '@/server/system';

export const dynamic = 'force-dynamic';

// Runs before loading.tsx streams, so a denied visitor gets a real 404 status rather than a 200 shell.
export default async function SystemLayout({ children }: { children: ReactNode }) {
  if (!(await diagnosticsVisible())) notFound();
  return children;
}
