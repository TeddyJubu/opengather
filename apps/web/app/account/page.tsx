import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { myInvitations, viewerKind } from '@/server/invitations';
import { SignOutButton } from './sign-out-button';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your events', robots: { index: false } };

// Shown in the event's own zone and labelled with it, like the invitation page, so a reader elsewhere is not misled.
const day = (d: Date | null, timeZone: string) =>
  d
    ? `${new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(d)} (${timeZone.replaceAll('_', ' ')} time)`
    : 'Date to be announced';

export default async function AccountPage() {
  const kind = await viewerKind();
  if (kind === 'anonymous' || kind === 'system') redirect('/sign-in');
  if (kind === 'guest')
    return (
      <>
        <h1 className="text-3xl font-semibold">Your events</h1>
        <p className="mt-4 mb-6">
          This browser is confirmed for one invitation only. To see all your invitations together, create an account with the same
          email.
        </p>
        <Link href="/sign-in">Sign in or create an account</Link>
        <div className="mt-8">
          <SignOutButton />
        </div>
      </>
    );

  const items = await myInvitations();
  return (
    <>
      <h1 className="text-3xl font-semibold">Your events</h1>
      {items.length === 0 ? (
        <p className="mt-4">No invitations for this email yet. When a host invites you, the event appears here.</p>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-md border border-border bg-surface" aria-label="Your invitations">
          {items.map((i) => (
            <li key={i.slug} className="grid gap-1 px-4 py-3.5">
              <Link href={`/e/${i.slug}`} className="font-semibold break-words">
                {i.title}
              </Link>
              <span className="text-[0.9375rem] text-text-muted">{day(i.startsAt, i.timeZone)}</span>
              <span className="text-[0.9375rem] font-semibold">Your response: {i.label}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8">
        <SignOutButton />
      </div>
    </>
  );
}
