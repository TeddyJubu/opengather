import type { Metadata } from 'next';
import { myBlocks } from '@/server/settings';
import { unlessForbidden } from '@/server/guard';
import { Denied } from '../denied';
import { BlocksForm } from './blocks-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Blocked people', robots: { index: false } };

export default async function BlocksPage() {
  const blocks = await unlessForbidden(myBlocks());
  if (!blocks) return <Denied />;
  return (
    <>
      <h1 className="text-3xl font-semibold">Blocked people</h1>
      <p className="mt-4 mb-6">
        Block someone by their email address. They cannot contact you or invite you, and neither of you can find the other. We
        never tell them. Payments either of you already owes stay on your receipts.
      </p>
      <BlocksForm initial={blocks.map((b) => b.email)} />
    </>
  );
}
