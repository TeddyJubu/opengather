'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Preferences } from '@/server/settings';
import { Button } from '@/ui/primitives';
import { savePreferencesAction, setMuteAction } from '../actions';

const CATEGORIES = [
  { key: 'event', label: 'Events', hint: 'Updates, reminders and announcements from events you are invited to.' },
  { key: 'conversation', label: 'Conversations', hint: 'Messages and replies sent to you.' },
  { key: 'community', label: 'Communities', hint: 'Posts and new events in communities you joined.' },
] as const;
const CHANNELS = [
  { key: 'email', label: 'Email' },
  { key: 'push', label: 'Push' },
] as const;
const UNREACHABLE =
  'We could not confirm with the server whether this worked. Check your connection, then reload the page to see the current state before trying again.';
const OFFLINE = 'You appear to be offline, so nothing was changed. Try again once you are back online.';
const DENIED = 'Your session has ended, so nothing was changed. Sign in again.';

type Message = { tone: 'ok' | 'error'; text: string } | null;

export function NotificationsForm({
  initial,
  muted,
}: {
  initial: Preferences;
  muted: { eventId: string; slug: string; title: string }[];
}) {
  const router = useRouter();
  const [prefs, setPrefs] = useState(initial);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [muteMessage, setMuteMessage] = useState<Message>(null);
  const [mutedList, setMutedList] = useState(muted);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending('prefs');
    setMessage(null);
    const r = await savePreferencesAction(prefs).catch(() => ({ status: 'unreachable' as const }));
    setPending(null);
    if (r.status === 'saved') {
      setPrefs(r.preferences);
      setMessage({ tone: 'ok', text: 'Notification settings saved.' });
    } else
      setMessage({
        tone: 'error',
        text:
          r.status === 'denied' ? DENIED : r.status === 'error' ? 'Your settings could not be saved. Try again.' : UNREACHABLE,
      });
  }

  async function unmute(event: { slug: string; title: string }) {
    if (pending) return;
    if (!navigator.onLine) return setMuteMessage({ tone: 'error', text: OFFLINE });
    setPending(event.slug);
    setMuteMessage(null);
    const r = await setMuteAction(event.slug, false).catch(() => ({ status: 'unreachable' as const }));
    setPending(null);
    if (r.status === 'saved') {
      setMutedList((l) => l.filter((m) => m.slug !== event.slug));
      setMuteMessage({ tone: 'ok', text: `Unmuted: ${event.title}.` });
      router.refresh();
    } else
      setMuteMessage({
        tone: 'error',
        text:
          r.status === 'denied'
            ? 'You no longer have access to that event, so it could not be changed.'
            : r.status === 'error'
              ? 'That event could not be unmuted. Try again.'
              : UNREACHABLE,
      });
  }

  return (
    <>
      <form onSubmit={save} className="grid gap-6" aria-busy={pending === 'prefs'}>
        {CATEGORIES.map((c) => (
          // Locked while saving: the answer replaces the choices, so an edit made meanwhile would be silently lost.
          <fieldset key={c.key} disabled={pending !== null} className="grid gap-2 rounded-md border border-border bg-surface p-4">
            <legend className="px-1 font-semibold">{c.label}</legend>
            <p className="text-[0.9375rem] text-text-muted">{c.hint}</p>
            <div className="flex flex-wrap gap-x-6">
              {CHANNELS.map((ch) => {
                const key = `${c.key}:${ch.key}` as keyof Preferences;
                return (
                  <label key={key} className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={prefs[key]}
                      onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                    />
                    {ch.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
        <p className="text-[0.9375rem] text-text-muted">
          Push notifications reach devices where you allowed them. Until the mobile app is available, this choice is saved for
          later.
        </p>
        <div>
          <Button type="submit" disabled={pending !== null}>
            {pending === 'prefs' ? 'Saving…' : 'Save notification settings'}
          </Button>
          <p role="status" className={`mt-2 min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
            {message?.text}
          </p>
        </div>
      </form>

      <section className="mt-8" aria-labelledby="muted-heading">
        <h2 id="muted-heading" className="text-xl font-semibold">
          Muted events
        </h2>
        {mutedList.length === 0 ? (
          <p className="mt-2">You have not muted any events. You can mute one from its invitation page.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-md border border-border bg-surface" aria-label="Muted events">
            {mutedList.map((m) => (
              <li key={m.eventId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <Link href={`/e/${m.slug}`} className="font-semibold break-words">
                  {m.title}
                </Link>
                <Button variant="secondary" disabled={pending !== null} onClick={() => unmute(m)}>
                  {pending === m.slug ? 'Unmuting…' : 'Unmute'}
                  <span className="sr-only"> {m.title}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className={`mt-2 min-h-6 ${muteMessage?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
          {muteMessage?.text}
        </p>
      </section>
    </>
  );
}
