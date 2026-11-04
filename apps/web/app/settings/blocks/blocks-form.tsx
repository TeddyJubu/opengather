'use client';

import { useId, useState, type FormEvent } from 'react';
import { Button, TextField } from '@/ui/primitives';
import { blockAction, unblockAction } from '../actions';
import { DENIED, OFFLINE, UNREACHABLE, unreachable, type Message } from '../form-messages';

export function BlocksForm({ initial }: { initial: string[] }) {
  const id = useId();
  const [list, setList] = useState(initial);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function block(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(undefined);
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    const r = await blockAction(email).catch(unreachable);
    setPending(false);
    if (r.status === 'blocked') {
      const address = email.trim().toLowerCase();
      setList((l) => (l.includes(address) ? l : [...l, address].sort()));
      setEmail('');
      return setMessage({ tone: 'ok', text: `${address} is blocked.` });
    }
    setMessage(null);
    if (r.status === 'invalid') return setError('Enter a valid email address, like name@example.com.');
    if (r.status === 'self') return setError('That is your own address.');
    setMessage({
      tone: 'error',
      text: r.status === 'denied' ? DENIED : r.status === 'error' ? 'Nothing was blocked. Try again.' : UNREACHABLE,
    });
  }

  async function unblock(address: string) {
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    const r = await unblockAction(address).catch(unreachable);
    setPending(false);
    if (r.status === 'removed' || r.status === 'not_found') {
      setList((l) => l.filter((x) => x !== address));
      return setMessage({ tone: 'ok', text: `${address} is no longer blocked.` });
    }
    setMessage({
      tone: 'error',
      text: r.status === 'denied' ? DENIED : r.status === 'error' ? 'Nothing was changed. Try again.' : UNREACHABLE,
    });
  }

  return (
    <>
      <form onSubmit={block} noValidate className="grid gap-3" aria-busy={pending}>
        <TextField
          id={`${id}-email`}
          label="Email address to block"
          type="email"
          autoComplete="off"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error}
        />
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Block'}
          </Button>
        </div>
      </form>
      <p role="status" className={`mt-2 min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
      <h2 className="mt-6 text-xl font-semibold">Blocked</h2>
      {list.length === 0 ? (
        <p className="mt-3">You have not blocked anyone.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-md border border-border bg-surface">
          {list.map((address) => (
            <li key={address} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span className="break-all">{address}</span>
              <Button variant="secondary" disabled={pending} onClick={() => unblock(address)} aria-label={`Unblock ${address}`}>
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
