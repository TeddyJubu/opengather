'use client';

import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/ui/primitives';
import { DENIED, OFFLINE, UNREACHABLE, unreachable, type Message } from '../../settings/form-messages';
import {
  cancelAction,
  previewInvitesAction,
  publishAction,
  removeGuestAction,
  sendInvitesAction,
  type PreviewState,
} from '../actions';

function Status({ message }: { message: Message }) {
  return (
    <p role="status" className={`min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
      {message?.text}
    </p>
  );
}

const failure = (status: string) =>
  status === 'denied'
    ? DENIED
    : status === 'unreachable'
      ? UNREACHABLE
      : 'Something went wrong, so nothing was changed. Try again.';

/** INV-002: copy, or the device's own share sheet where the browser has one. Neither sends anything by itself. */
const noSubscribe = () => () => {};

export function ShareLink({ url }: { url: string }) {
  const [message, setMessage] = useState<Message>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage({ tone: 'ok', text: 'Link copied. Paste it wherever you talk to your guests.' });
    } catch {
      setMessage({ tone: 'error', text: 'Your browser did not allow copying. Select the link above and copy it yourself.' });
    }
  }
  // false on the server and during hydration, the real answer after it: no mismatch between the two renders.
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => 'share' in navigator,
    () => false,
  );
  async function share() {
    try {
      await navigator.share({ url });
    } catch {
      /* Closing the share sheet is not an error. */
    }
  }
  return (
    <div className="grid gap-3">
      <label htmlFor="share-url" className="font-semibold">
        Event link
      </label>
      <input
        id="share-url"
        readOnly
        value={url}
        onFocus={(e) => e.target.select()}
        className="min-h-11 w-full rounded-sm border border-border-strong bg-surface-sunken px-3 text-text"
      />
      <div className="flex flex-wrap gap-2">
        <Button onClick={copy}>Copy link</Button>
        {canShare && (
          <Button variant="secondary" onClick={share}>
            Share…
          </Button>
        )}
      </div>
      <Status message={message} />
    </div>
  );
}

export function PublishButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  async function go() {
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    const r = await publishAction(slug).catch(unreachable);
    setPending(false);
    if (r.status === 'published') {
      setMessage({ tone: 'ok', text: 'Published. Share the link or invite people by email.' });
      return router.refresh();
    }
    setMessage({
      tone: 'error',
      text:
        r.status === 'invalid'
          ? `Not published yet. ${r.problems.join(' ')}`
          : r.status === 'canceled'
            ? 'This event was canceled.'
            : failure(r.status),
    });
  }
  return (
    <div className="grid gap-2">
      <div>
        <Button onClick={go} disabled={pending}>
          {pending ? 'Publishing…' : 'Publish'}
        </Button>
      </div>
      <Status message={message} />
    </div>
  );
}

export function CancelEvent({ slug, isDraft }: { slug: string; isDraft: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  async function go() {
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    const r = await cancelAction(slug).catch(unreachable);
    setPending(false);
    if (r.status === 'deleted') return router.push('/host');
    if (r.status === 'canceled') {
      setAsking(false);
      return router.refresh();
    }
    setMessage({ tone: 'error', text: failure(r.status) });
  }
  return (
    <div className="grid gap-3">
      {!asking ? (
        <div>
          <Button variant="secondary" onClick={() => setAsking(true)}>
            {isDraft ? 'Delete draft' : 'Cancel event'}
          </Button>
        </div>
      ) : (
        <div role="alert" className="grid gap-3 rounded-md border-2 border-danger bg-surface p-4">
          <p>
            {isDraft
              ? 'Delete this draft? Nobody was invited, so nobody is told. This cannot be undone.'
              : 'Cancel this event? Nobody can respond any more, and everyone who answered Going or Maybe gets an email saying it is canceled. This cannot be undone.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={go} disabled={pending} className="bg-danger hover:bg-danger">
              {pending ? 'Working…' : isDraft ? 'Delete draft' : 'Cancel event'}
            </Button>
            <Button variant="secondary" onClick={() => setAsking(false)} disabled={pending}>
              Keep it
            </Button>
          </div>
        </div>
      )}
      <Status message={message} />
    </div>
  );
}

/** INV-003: addresses in, a preview of exactly who gets what, then one confirmed send. */
export function InvitePanel({ slug, sample }: { slug: string; sample: { subject: string; text: string } }) {
  const router = useRouter();
  const [raw, setRaw] = useState('');
  const [preview, setPreview] = useState<Extract<PreviewState, { status: 'preview' }> | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function check() {
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    setMessage(null);
    const r = await previewInvitesAction(slug, raw).catch(unreachable);
    setPending(false);
    if (r.status !== 'preview') return setMessage({ tone: 'error', text: failure(r.status) });
    setPreview(r);
    if (!r.valid.length) setMessage({ tone: 'error', text: 'There is nobody new to invite in that list.' });
  }

  async function send() {
    if (!preview || !navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    const r = await sendInvitesAction(slug, preview.valid).catch(unreachable);
    setPending(false);
    if (r.status === 'sent') {
      setRaw('');
      setPreview(null);
      setMessage({
        tone: 'ok',
        text: `${r.count} ${r.count === 1 ? 'invitation is' : 'invitations are'} on the way. The guest list shows when each email has been handed to the mail server.`,
      });
      return router.refresh();
    }
    setMessage({
      tone: 'error',
      text:
        r.status === 'not_published'
          ? 'Publish the event before inviting people.'
          : r.status === 'too_many'
            ? 'That is too many addresses at once. Send up to 200 at a time.'
            : failure(r.status),
    });
  }

  return (
    <div className="grid gap-4">
      {!preview ? (
        <>
          <div className="grid gap-1.5">
            <label htmlFor="invite-emails" className="font-semibold">
              Email addresses
            </label>
            <p id="invite-emails-hint" className="text-sm text-text-muted">
              One per line, or separated by commas. Up to 200 at a time.
            </p>
            <textarea
              id="invite-emails"
              rows={4}
              value={raw}
              aria-describedby="invite-emails-hint"
              onChange={(e) => setRaw(e.target.value)}
              className="min-h-11 w-full rounded-sm border border-border-strong bg-surface px-3 py-2 text-text"
            />
          </div>
          <div>
            <Button onClick={check} disabled={pending || !raw.trim()}>
              {pending ? 'Checking…' : 'Preview invitations'}
            </Button>
          </div>
        </>
      ) : (
        <div className="grid gap-4">
          {preview.valid.length > 0 && (
            <div>
              <h3 className="font-semibold">
                {preview.valid.length} {preview.valid.length === 1 ? 'person' : 'people'} will get this email
              </h3>
              <ul className="mt-2 ml-6 list-disc break-all" aria-label="Will be invited">
                {preview.valid.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.skipped.length > 0 && (
            <p>
              <strong>Already invited or removed, not emailed:</strong>{' '}
              <span className="break-all">{preview.skipped.join(', ')}</span>
            </p>
          )}
          {preview.invalid.length > 0 && (
            <p className="text-danger">
              <strong>Not email addresses, skipped:</strong> <span className="break-all">{preview.invalid.join(', ')}</span>
            </p>
          )}
          <figure className="rounded-md border border-border bg-surface-sunken p-4">
            <figcaption className="text-sm font-semibold text-text-muted">The email they get</figcaption>
            <p className="mt-2 font-semibold">{sample.subject}</p>
            <pre className="mt-2 font-sans whitespace-pre-wrap">{sample.text}</pre>
          </figure>
          <div className="flex flex-wrap gap-2">
            <Button onClick={send} disabled={pending || preview.valid.length === 0 || preview.tooMany}>
              {pending ? 'Sending…' : `Send ${preview.valid.length} ${preview.valid.length === 1 ? 'invitation' : 'invitations'}`}
            </Button>
            <Button variant="secondary" onClick={() => setPreview(null)} disabled={pending}>
              Change the list
            </Button>
          </div>
        </div>
      )}
      <Status message={message} />
    </div>
  );
}

export function RemoveGuest({ slug, email }: { slug: string; email: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setPending(true);
    const r = await removeGuestAction(slug, email).catch(unreachable);
    setPending(false);
    if (r.status === 'removed') return router.refresh();
    setError(failure(r.status));
  }
  if (!asking)
    return (
      <button
        type="button"
        className="min-h-11 justify-self-start text-sm font-semibold text-danger underline"
        onClick={() => setAsking(true)}
      >
        Remove<span className="sr-only"> {email}</span>
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2" role="group" aria-label={`Remove ${email}?`}>
      <span className="text-sm">Remove? Their link stops working and any place they had is freed.</span>
      <Button onClick={go} disabled={pending} className="min-h-9 px-3 text-sm">
        {pending ? 'Removing…' : 'Yes, remove'}
      </Button>
      <Button variant="secondary" onClick={() => setAsking(false)} disabled={pending} className="min-h-9 px-3 text-sm">
        No
      </Button>
      {error && (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
