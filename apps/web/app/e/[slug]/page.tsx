import type { Metadata } from 'next';
import Link from 'next/link';
import { codeLifetimeMinutes } from '@/server/auth';
import { INTENTS, invitationView, type Intent } from '@/server/invitations';
import { MuteToggle } from './mute-toggle';
import { RsvpForm } from './rsvp-form';
import { VerifyInvitation } from './verify';

export const dynamic = 'force-dynamic';
// One generic title for every state: share previews and history never carry an invite-only event's details.
export const metadata: Metadata = { title: 'Invitation', robots: { index: false, follow: false } };

function when(startsAt: Date | null, timeZone: string) {
  if (!startsAt) return 'Date to be announced';
  const local = new Intl.DateTimeFormat('en', { dateStyle: 'full', timeStyle: 'short', timeZone }).format(startsAt);
  return `${local} (${timeZone.replaceAll('_', ' ')} time)`;
}

export default async function InvitationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await invitationView(slug);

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
  return (
    <>
      <article className="rounded-lg border border-border bg-surface p-6">
        <p className="text-sm font-semibold text-text-muted">You’re invited</p>
        <h1 className="mt-1 font-display text-4xl leading-tight font-semibold break-words">{view.event.title}</h1>
        <p className="mt-3">{when(view.event.startsAt, view.event.timeZone)}</p>
      </article>
      <section className="mt-6" aria-label="Your response">
        <p className="mb-4 text-text-muted">
          {view.asAccount ? 'Signed in as' : 'Confirmed as'} <strong className="text-text">{view.email}</strong>.{' '}
          {current ? '' : 'You haven’t responded yet.'}
        </p>
        <RsvpForm slug={slug} current={current} />
      </section>
      <MuteToggle slug={slug} muted={view.muted} />
      {!view.asAccount && (
        <p className="mt-8 text-text-muted">
          Want all your invitations in one place? <Link href="/sign-in">Create an account</Link> with the same email. It’s
          optional.
        </p>
      )}
    </>
  );
}
