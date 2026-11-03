import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ForbiddenError, hostEvent, publicUrl } from '@/server/hosting';
import { Button } from '@/ui/primitives';
import { RichText } from '@/ui/rich-text';
import { formatWhen } from '@/ui/when';
import { requireHost } from '../require-account';
import { CancelEvent, InvitePanel, PublishButton, RemoveGuest, ShareLink } from './manage';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Manage event', robots: { index: false } };

const VISIBILITY = {
  unlisted: 'Anyone with the link can see it and respond. Anyone you forward it to can too.',
  invite_only: 'Only the people you invite by email can open it.',
  public: 'Anyone with the link can see it and respond.',
} as Record<string, string>;

const DELIVERY = { queued: 'Email queued', sent: 'Email handed to the mail server' } as Record<string, string>;

export default async function ManageEventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requireHost(`/host/${slug}`);
  const view = await hostEvent(slug).catch((err: unknown) => {
    // Someone else's event and a missing one look the same.
    if (err instanceof ForbiddenError) notFound();
    throw err;
  });
  const { event, venue, capacity, guests, hostName } = view;
  const url = new URL(`/e/${slug}`, publicUrl()).toString();
  const active = guests.filter((g) => g.status !== 'Removed');
  const count = (s: string) => active.filter((g) => g.status === s).length;
  const seats = active.filter((g) => g.status === 'Going').reduce((n, g) => n + g.partySize, 0);

  return (
    <>
      <p className="text-sm">
        <Link href="/host">← Hosting</Link>
      </p>
      <article className="mt-3 rounded-lg border border-border bg-surface p-6">
        <p className="text-sm font-semibold text-text-muted">
          {event.status === 'draft' ? 'Draft: only you can see this' : event.status === 'canceled' ? 'Canceled' : 'Published'}
        </p>
        <h1 className="mt-1 font-display text-4xl leading-tight font-semibold break-words">{event.title}</h1>
        <p className="mt-3">{formatWhen(event.startsAt, event.timeZone, event.endsAt)}</p>
        {event.locationArea && <p className="mt-1">{event.locationArea}</p>}
        {venue && (
          <p className="mt-1 text-text-muted">
            Exact place (confirmed guests only): <span className="text-text break-words">{venue}</span>
          </p>
        )}
        {event.description && (
          <div className="mt-4">
            <RichText text={event.description} />
          </div>
        )}
        <p className="mt-4 text-sm text-text-muted">{VISIBILITY[event.visibility]}</p>
        {event.status !== 'canceled' && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" asChild>
              <Link href={`/host/${slug}/edit`}>Edit details</Link>
            </Button>
            {event.status !== 'draft' && (
              <Button variant="secondary" asChild>
                <Link href={`/e/${slug}`}>See the guest view</Link>
              </Button>
            )}
          </div>
        )}
      </article>

      {event.status === 'draft' && (
        <section className="mt-8 grid gap-3" aria-labelledby="publish-heading">
          <h2 id="publish-heading" className="text-2xl font-semibold">
            Publish
          </h2>
          <p>When it is ready, publish it to get a link you can share and to invite people by email.</p>
          <PublishButton slug={slug} />
        </section>
      )}

      {event.status === 'published' && (
        <>
          <section className="mt-8 grid gap-3" aria-labelledby="share-heading">
            <h2 id="share-heading" className="text-2xl font-semibold">
              Share
            </h2>
            {event.visibility === 'invite_only' ? (
              <p>
                This event is for invited people only: the link works only for addresses you invite below. Sharing it does not let
                anyone else in.
              </p>
            ) : (
              <p>
                Anyone with this link can see the event and respond. It does not let them manage the event or see the guest list.
              </p>
            )}
            <ShareLink url={url} />
          </section>
          <section className="mt-8 grid gap-3" aria-labelledby="invite-heading">
            <h2 id="invite-heading" className="text-2xl font-semibold">
              Invite by email
            </h2>
            <InvitePanel
              slug={slug}
              sample={{
                subject: hostName ? `${hostName} invited you: ${event.title}` : `You’re invited: ${event.title}`,
                text: `${hostName ? `${hostName} invited you` : 'You’re invited'} to ${event.title}.\n\nWhen: ${formatWhen(event.startsAt, event.timeZone)}\n\nSee the invitation and respond:\n${url}\n\nYou will confirm this email address with a one-time code. No password or app needed.`,
              }}
            />
          </section>
        </>
      )}

      {event.status !== 'draft' && (
        <section className="mt-8" aria-labelledby="guests-heading">
          <h2 id="guests-heading" className="text-2xl font-semibold">
            Guests
          </h2>
          <p className="mt-2">
            {seats} going{capacity.total !== null ? ` (${capacity.total - capacity.taken} of ${capacity.total} places left)` : ''}
            , {count('Maybe')} maybe, {count("Can't go")} can’t go, {count('No answer yet')} not answered yet.
          </p>
          {guests.length === 0 ? (
            <p className="mt-4 text-text-muted">Nobody yet. Invite people above or share the link.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border rounded-md border border-border bg-surface" aria-label="Guest list">
              {guests.map((g) => (
                <li key={g.email} className="grid gap-1 px-4 py-3">
                  <span className="font-semibold break-all">
                    {g.name ? `${g.name} · ` : ''}
                    {g.email}
                  </span>
                  <span className="text-[0.9375rem]">
                    <strong>{g.status}</strong>
                    {g.status === 'Going' && g.partySize > 1 ? ` (party of ${g.partySize})` : ''}
                    <span className="text-text-muted">
                      {' · '}
                      {g.source === 'link' ? 'Joined with the link' : g.delivery ? DELIVERY[g.delivery] : 'Invited'}
                    </span>
                  </span>
                  {g.status !== 'Removed' && event.status === 'published' && <RemoveGuest slug={slug} email={g.email} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {event.status !== 'canceled' && (
        <section className="mt-10 border-t border-border pt-6" aria-labelledby="danger-heading">
          <h2 id="danger-heading" className="sr-only">
            {event.status === 'draft' ? 'Delete draft' : 'Cancel event'}
          </h2>
          <CancelEvent slug={slug} isDraft={event.status === 'draft'} />
        </section>
      )}
    </>
  );
}
