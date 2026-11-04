import type { Metadata } from 'next';
import Link from 'next/link';
import { codeLifetimeMinutes } from '@/server/auth';
import { INTENTS, invitationView, type EventPreview, type Intent } from '@/server/invitations';
import { Button } from '@/ui/primitives';
import { RichText } from '@/ui/rich-text';
import { formatWhen } from '@/ui/when';
import { MuteToggle } from './mute-toggle';
import { RsvpForm } from './rsvp-form';
import { VerifyInvitation } from './verify';

export const dynamic = 'force-dynamic';
// One generic title for every state: share previews and history never carry an invite-only event's details.
export const metadata: Metadata = { title: 'Invitation', robots: { index: false, follow: false } };

function EventCard({ event, venue, label }: { event: EventPreview; venue?: string | null; label: string }) {
  return (
    <article className="rounded-lg border border-border bg-surface p-6">
      <p className="text-sm font-semibold text-text-muted">{label}</p>
      <h1 className="mt-1 font-display text-4xl leading-tight font-semibold break-words">{event.title}</h1>
      {event.status === 'canceled' && (
        <p role="note" className="mt-3 rounded-sm border-2 border-danger px-3 py-2 font-semibold">
          This event was canceled.
        </p>
      )}
      <p className="mt-3">{formatWhen(event.startsAt, event.timeZone, event.endsAt)}</p>
      {event.locationArea && <p className="mt-1">{event.locationArea}</p>}
      {venue && (
        <p className="mt-1">
          <span className="text-text-muted">Where exactly: </span>
          <span className="break-words">{venue}</span>
        </p>
      )}
      {event.hostName && <p className="mt-1 text-text-muted">Hosted by {event.hostName}</p>}
      {event.description && (
        <div className="mt-4">
          <RichText text={event.description} />
        </div>
      )}
    </article>
  );
}

export default async function InvitationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await invitationView(slug);

  if (view.state === 'verify' && view.preview)
    return (
      <>
        <EventCard event={view.preview} label="You’re invited" />
        {view.preview.status !== 'canceled' && (
          <section className="mt-6" aria-labelledby="respond-heading">
            <h2 id="respond-heading" className="text-xl font-semibold">
              Respond
            </h2>
            <p className="mt-2 mb-6">
              Confirm your email address to respond. You do not need an app or a password. The host sees your answer and your
              email address.
            </p>
            {view.signedInElsewhere && (
              <p className="mb-6 rounded-md border border-border bg-surface p-4">
                This browser is confirmed for a different invitation. Confirming here switches it to this one.
              </p>
            )}
            <VerifyInvitation slug={slug} codeMinutes={codeLifetimeMinutes()} open />
          </section>
        )}
      </>
    );

  if (view.state === 'verify')
    return (
      <>
        <h1 className="font-display text-4xl leading-tight font-semibold">You’re invited</h1>
        <p className="mt-4 mb-6 text-lg">
          To see this invitation and respond, confirm the email address it was sent to. You do not need an app or a password.
        </p>
        {view.signedInElsewhere && (
          <p className="mb-6 rounded-md border border-border bg-surface p-4">
            This browser is confirmed for a different invitation. Confirming here switches it to this one.
          </p>
        )}
        <VerifyInvitation slug={slug} codeMinutes={codeLifetimeMinutes()} />
      </>
    );

  if (view.state === 'denied')
    return (
      <>
        <h1 className="text-3xl font-semibold">This invitation isn’t available</h1>
        {view.reason === 'removed' ? (
          <p className="mt-4">You can no longer respond to this invitation.</p>
        ) : (
          <>
            <p className="mt-4 mb-6">
              We could not find an invitation for <strong>{view.email}</strong> at this link. If it was sent to another of your
              addresses, confirm that one instead. Doing so signs this browser out of {view.email}.
            </p>
            <VerifyInvitation slug={slug} codeMinutes={codeLifetimeMinutes()} />
          </>
        )}
      </>
    );

  const p = view.participation;
  const current = p && INTENTS.includes(p.intent as Intent) ? (p.intent as Intent) : null;
  const canceled = view.event.status === 'canceled';
  return (
    <>
      {view.isHost && (
        <p className="mb-4 rounded-md border border-border bg-surface p-4">
          You are the host. Guests see this page too, but the exact place only once their place is confirmed.{' '}
          <Link href={`/host/${slug}`}>Manage the event</Link>
        </p>
      )}
      <EventCard event={view.event} venue={view.venue} label={view.isHost ? 'Your event' : 'You’re invited'} />
      {!view.isHost && !canceled && (
        <section className="mt-6" aria-label="Your response">
          <p className="mb-4 text-text-muted">
            {view.asAccount ? 'Signed in as' : 'Confirmed as'} <strong className="text-text">{view.email}</strong>.{' '}
            {current ? '' : 'You haven’t responded yet.'}
          </p>
          <RsvpForm slug={slug} current={current} />
          {view.event.locationArea && !view.venue && current !== 'declined' && (
            <p className="mt-2 text-sm text-text-muted">The exact place is shown here once your place is confirmed.</p>
          )}
        </section>
      )}
      {!view.isHost && !canceled && <MuteToggle slug={slug} muted={view.muted} />}
      {!view.asAccount && (
        <p className="mt-8 text-text-muted">
          Want all your invitations in one place? <Link href="/sign-in">Create an account</Link> with the same email. It’s
          optional.
        </p>
      )}
      {view.isHost && (
        <div className="mt-6">
          <Button variant="secondary" asChild>
            <Link href={`/host/${slug}`}>Back to managing</Link>
          </Button>
        </div>
      )}
    </>
  );
}
