import type { Metadata } from 'next';
import { mySessions } from '@/server/settings';
import { unlessForbidden } from '@/server/guard';
import { Denied } from '../denied';
import { SessionsPanel } from './sessions-panel';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Signed-in devices', robots: { index: false } };

export default async function SessionsPage() {
  const sessions = await unlessForbidden(mySessions());
  if (!sessions) return <Denied />;
  return (
    <>
      <h1 className="text-3xl font-semibold">Signed-in devices</h1>
      <p className="mt-4 mb-6">
        These are the browsers signed in to your account, including ones confirmed for a single invitation. Signing one out takes
        effect on its next request.
      </p>
      <SessionsPanel sessions={sessions.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() }))} />
    </>
  );
}
