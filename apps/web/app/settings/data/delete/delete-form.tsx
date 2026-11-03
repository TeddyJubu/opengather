'use client';

import { useId, useState, type FormEvent } from 'react';
import { Button, TextField } from '@/ui/primitives';
import { deleteAccountAction } from '../../actions';
import { DENIED, OFFLINE, UNREACHABLE, unreachable, type Message } from '../../form-messages';

export function DeleteForm() {
  const id = useId();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(undefined);
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    // On success the action redirects, so only a refusal or failure comes back here.
    const r = await deleteAccountAction(typed).catch(unreachable);
    setPending(false);
    setMessage(null);
    if (r.status === 'mismatch') return setError('That is not the email address of this account. Nothing was deleted.');
    setMessage({
      tone: 'error',
      text: r.status === 'denied' ? DENIED : r.status === 'error' ? 'Nothing was deleted. Try again.' : UNREACHABLE,
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-8 grid gap-3 rounded-md border border-border bg-surface p-4"
      aria-busy={pending}
    >
      <TextField
        id={`${id}-confirm`}
        label="Type your email address to confirm"
        hint="This cannot be undone."
        type="email"
        autoComplete="off"
        inputMode="email"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        error={error}
      />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Deleting…' : 'Delete my account'}
        </Button>
      </div>
      <p role="status" className={`min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
    </form>
  );
}
