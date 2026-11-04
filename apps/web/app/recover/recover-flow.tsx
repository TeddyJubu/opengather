'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmailCodeForm } from '@/ui/email-code-form';
import { Button } from '@/ui/primitives';
import { openRecoveredAction } from '../settings/actions';
import { OFFLINE, UNREACHABLE, unreachable, type Message } from '../settings/form-messages';

export function RecoverForm({ codeMinutes }: { codeMinutes: number }) {
  const router = useRouter();
  return (
    <EmailCodeForm signInFields={{}} codeMinutes={codeMinutes} submitLabel="Confirm email" onVerified={() => router.refresh()} />
  );
}

type Item = { slug: string; title: string; startsAt: string | null; timeZone: string };

const when = (startsAt: string | null, timeZone: string) =>
  startsAt
    ? `${new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(startsAt))} (${timeZone.replaceAll('_', ' ')} time)`
    : 'Date to be announced';

export function RecoverList({ items }: { items: Item[] }) {
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);

  async function open(slug: string) {
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(slug);
    // On success the action redirects to the event, with this browser now confirmed for it.
    const r = await openRecoveredAction(slug).catch(unreachable);
    setPending(null);
    setMessage({
      tone: 'error',
      text:
        // Denied: the invitation was withdrawn meanwhile (a new code cannot help) or the session ended. Reloading shows
        // whichever is true: the current list, or the email form.
        r.status === 'denied'
          ? 'That invitation is no longer available. Reload the page to see your current invitations.'
          : r.status === 'error'
            ? 'That invitation could not be opened. Try again.'
            : UNREACHABLE,
    });
  }

  if (items.length === 0)
    return <p className="mt-4">This email has no invitations. Ask the host to check the address they used.</p>;
  return (
    <>
      <p className="mt-4">Your email is confirmed. Choose the event to open.</p>
      <ul className="mt-4 divide-y divide-border rounded-md border border-border bg-surface" aria-busy={pending !== null}>
        {items.map((i) => (
          <li key={i.slug} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span className="grid gap-1">
              <span className="font-semibold">{i.title}</span>
              <span className="text-[0.9375rem] text-text-muted">{when(i.startsAt, i.timeZone)}</span>
            </span>
            <Button variant="secondary" disabled={pending !== null} onClick={() => open(i.slug)} aria-label={`Open ${i.title}`}>
              {pending === i.slug ? 'Opening…' : 'Open'}
            </Button>
          </li>
        ))}
      </ul>
      <p role="status" className={`mt-2 min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
    </>
  );
}
