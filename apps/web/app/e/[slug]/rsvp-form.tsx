'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveRsvp, type RsvpState } from './actions';

const CHOICES = [
  { intent: 'going', label: 'Going' },
  { intent: 'maybe', label: 'Maybe' },
  { intent: 'declined', label: "Can't go" },
] as const;
type Choice = (typeof CHOICES)[number]['intent'];

const MESSAGE: Record<Exclude<RsvpState['status'], 'saved'>, string> = {
  full: 'This event is full, so we could not add you. Your previous response is unchanged.',
  closed: 'This event is no longer taking responses, so yours was not saved.',
  denied: 'This invitation is no longer available to you, so your response was not saved.',
  error: 'Your email is confirmed, but your response was not saved. Try again.',
};

const CONFIRMATION = {
  Confirmed: 'You are going. Your place is confirmed.',
  Maybe: 'Saved: maybe. You can change this any time.',
  "Can't go": 'Saved: you can’t go. You can change this any time.',
  'Not answered': 'Saved.',
} as const;

export function RsvpForm({ slug, current }: { slug: string; current: Choice | null }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Choice | null>(current);
  const [pending, setPending] = useState<Choice | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  async function choose(intent: Choice) {
    if (pending) return;
    if (!navigator.onLine)
      return setMessage({
        tone: 'error',
        text: 'You appear to be offline. Your email is confirmed, but your response was not saved. Try again once you are back online.',
      });
    setPending(intent);
    setMessage(null);
    let r: RsvpState;
    try {
      r = await saveRsvp(slug, intent);
    } catch {
      r = { status: 'error' };
    }
    setPending(null);
    // Seats are allocated by the server; the choice shows as made only once it confirms (no optimistic UI).
    if (r.status === 'saved') {
      setChosen(intent);
      setMessage({ tone: 'ok', text: CONFIRMATION[r.label] });
      router.refresh();
    } else setMessage({ tone: 'error', text: MESSAGE[r.status] });
  }

  return (
    <fieldset className="grid gap-3" aria-busy={pending !== null}>
      <legend className="mb-2 text-lg font-semibold">Will you be there?</legend>
      <div className="grid grid-cols-3 gap-2">
        {CHOICES.map((c) => (
          <button
            key={c.intent}
            type="button"
            aria-pressed={chosen === c.intent}
            disabled={pending !== null}
            onClick={() => choose(c.intent)}
            className="min-h-11 rounded-sm border border-border-strong bg-surface px-2 font-semibold text-text hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-60 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary"
          >
            {pending === c.intent ? 'Saving…' : c.label}
            {chosen === c.intent && pending === null && <span className="sr-only"> (your response)</span>}
          </button>
        ))}
      </div>
      <p role="status" className={`min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
    </fieldset>
  );
}
