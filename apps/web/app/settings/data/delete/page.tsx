import type { Metadata } from 'next';
import Link from 'next/link';
import { myDeletionImpact } from '@/server/settings';
import { unlessForbidden } from '@/server/guard';
import { Denied } from '../../denied';
import { DeleteForm } from './delete-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Delete your account', robots: { index: false } };

export default async function DeletePage() {
  const impact = await unlessForbidden(myDeletionImpact());
  if (!impact) return <Denied />;
  return (
    <>
      <h1 className="text-3xl font-semibold">Delete your account</h1>
      <p className="mt-4">
        Want a copy first? <Link href="/settings/data">Download your data</Link> before you continue.
      </p>
      <h2 className="mt-6 text-xl font-semibold">What happens</h2>
      <ul className="mt-3 grid list-disc gap-2 pl-6">
        <li>You are signed out everywhere, straight away.</li>
        <li>Your profile, photo, settings, blocks and replies are deleted. Seats you held are given back to each event.</li>
        <li>
          {impact.hostedEvents === 0
            ? 'You do not host any events, so no event is affected.'
            : `You host ${impact.hostedEvents} ${impact.hostedEvents === 1 ? 'event' : 'events'}. Drafts are deleted. Published events are canceled, and everyone who answered Going or Maybe is told by email.`}
        </li>
        <li>
          {impact.retainedFinancialRecords === 0
            ? 'You have no payments, so no financial records are kept.'
            : `${impact.retainedFinancialRecords} payment records are kept, as the law requires, without your profile.`}
        </li>
        <li>Hosts keep the invitation they sent to your address, because that list is theirs.</li>
      </ul>
      <DeleteForm />
    </>
  );
}
