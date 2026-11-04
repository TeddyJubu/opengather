'use client';

import { useState } from 'react';
import { Button } from '@/ui/primitives';
import { setMuteAction } from '../../settings/actions';

/** AUTH-006: mute one event. Receipts and security notices still arrive (they are transactional). */
export function MuteToggle({ slug, muted: initial }: { slug: string; muted: boolean }) {
  const [muted, setMuted] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  async function toggle() {
    if (pending) return;
    if (!navigator.onLine)
      return setMessage({
        tone: 'error',
        text: 'You appear to be offline, so nothing was changed. Try again once you are back online.',
      });
    setPending(true);
    setMessage(null);
    const r = await setMuteAction(slug, !muted).catch(() => ({ status: 'unreachable' as const }));
    setPending(false);
    if (r.status === 'saved') {
      setMuted(r.muted);
      setMessage({
        tone: 'ok',
        text: r.muted
          ? 'Muted. You will still get receipts and anything you need to attend.'
          : 'Unmuted. You will get this event’s updates again.',
      });
    } else
      setMessage({
        tone: 'error',
        text:
          r.status === 'denied'
            ? 'This invitation is no longer available to you, so nothing was changed.'
            : r.status === 'error'
              ? 'Nothing was changed. Try again.'
              : 'We could not confirm with the server whether this worked. Reload the page to see the current state.',
      });
  }

  return (
    <section className="mt-8" aria-labelledby="mute-heading">
      <h2 id="mute-heading" className="text-lg font-semibold">
        Updates from this event
      </h2>
      <p className="mt-1 mb-3 text-text-muted">
        {muted
          ? 'Muted: you get only receipts and anything you need to attend.'
          : 'You get this event’s updates, following your notification settings.'}
      </p>
      <Button variant="secondary" aria-pressed={muted} disabled={pending} onClick={toggle}>
        {/* One stable name for a toggle: assistive tech announces "pressed" for muted. The text above says the state. */}
        {pending ? 'Saving…' : 'Mute this event'}
      </Button>
      <p role="status" className={`mt-2 min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
    </section>
  );
}
