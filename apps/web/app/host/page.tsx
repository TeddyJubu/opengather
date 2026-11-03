import type { Metadata } from 'next';
import Link from 'next/link';
import { myHostedEvents } from '@/server/hosting';
import { Button } from '@/ui/primitives';
import { formatWhen } from '@/ui/when';
import { requireHost } from './require-account';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Hosting', robots: { index: false } };

const STATUS = { draft: 'Draft', published: 'Published', canceled: 'Canceled' } as Record<string, string>;
const VISIBILITY = { unlisted: 'Anyone with the link', invite_only: 'Invited people only', public: 'Public' } as Record<
  string,
  string
>;

export default async function HostPage() {
  await requireHost('/host');
  const events = await myHostedEvents();
  const now = new Date();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Hosting</h1>
        <Button asChild>
          <Link href="/host/new">Create an event</Link>
        </Button>
      </div>
      {events.length === 0 ? (
        <p className="mt-6">You have not created an event yet. Start with a title; you can save a draft and finish it later.</p>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-md border border-border bg-surface" aria-label="Events you host">
          {events.map((e) => {
            const past = e.status === 'published' && e.startsAt && (e.endsAt ?? e.startsAt) < now;
            return (
              <li key={e.slug} className="grid gap-1 px-4 py-3.5">
                <Link href={`/host/${e.slug}`} className="font-semibold break-words">
                  {e.title}
                </Link>
                <span className="text-[0.9375rem] text-text-muted">{formatWhen(e.startsAt, e.timeZone, null, 'medium')}</span>
                <span className="text-[0.9375rem]">
                  <strong>{past ? 'Ended' : STATUS[e.status]}</strong> · {VISIBILITY[e.visibility]}
                  {e.status !== 'draft' && ` · ${e.seats} going${e.maybe ? `, ${e.maybe} maybe` : ''}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
