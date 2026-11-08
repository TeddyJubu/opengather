import type { Metadata } from 'next';
import Link from 'next/link';
import { myExportStatus } from '@/server/settings';
import { unlessForbidden } from '@/server/guard';
import { Denied } from '../denied';
import { ExportPanel } from './export-panel';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your data', robots: { index: false } };

export default async function DataPage() {
  const status = await unlessForbidden(myExportStatus());
  if (!status) return <Denied />;
  return (
    <>
      <h1 className="text-3xl font-semibold">Your data</h1>
      <h2 className="mt-6 text-xl font-semibold">Download a copy</h2>
      <p className="mt-2 mb-4">
        A file with your profile, settings, blocks and invitations. Only you can download it, and the link stops working after 24
        hours.
      </p>
      <ExportPanel status={status.state === 'ready' ? { ...status, expiresAt: status.expiresAt.toISOString() } : status} />
      <h2 className="mt-10 text-xl font-semibold">Delete your account</h2>
      <p className="mt-2 mb-4">Before anything is deleted you will see exactly what happens to your events and records.</p>
      <Link href="/settings/data/delete" className="font-semibold">
        Review account deletion
      </Link>
    </>
  );
}
