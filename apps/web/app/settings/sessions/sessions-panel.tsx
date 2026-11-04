'use client';

import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/ui/primitives';
import { signOutHere } from '@/ui/sign-out';
import { revokeOtherSessionsAction, revokeSessionAction } from '../actions';

export interface SessionRow {
  id: string;
  device: string;
  createdAt: string;
  current: boolean;
  invitationOnly: string | null;
}

const OFFLINE = 'You appear to be offline, so nothing was signed out. Try again once you are back online.';
const UNREACHABLE =
  'We could not confirm with the server whether this worked. Check your connection, then reload the page to see which devices are signed in.';
const DENIED = 'Your own session has ended, so you cannot manage devices from here. Sign in again.';

/** The server renders UTC (it does not know your zone); the browser then shows its own local time. */
function When({ iso }: { iso: string }) {
  // False while rendering on the server and hydrating, true afterwards: no mismatch, no effect.
  const local = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const opts = { dateStyle: 'medium', timeStyle: 'short' } as const;
  const text = local
    ? new Intl.DateTimeFormat(undefined, opts).format(new Date(iso))
    : `${new Intl.DateTimeFormat('en', { ...opts, timeZone: 'UTC' }).format(new Date(iso))} UTC`;
  return <time dateTime={iso}>{text}</time>;
}

export function SessionsPanel({ sessions }: { sessions: SessionRow[] }) {
  const router = useRouter();
  // Rows signed out here disappear at once; the refreshed list from the server replaces the rest.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [pending, setPending] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [othersEnded, setOthersEnded] = useState(false);
  const rows = sessions.filter((r) => !removed.has(r.id) && (r.current || !othersEnded));
  const others = rows.filter((r) => !r.current);

  async function revoke(row: SessionRow) {
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(row.id);
    setMessage(null);
    const r = await revokeSessionAction(row.id).catch(() => ({ status: 'unreachable' as const }));
    setPending(null);
    if (r.status === 'revoked' || r.status === 'not_found') {
      setRemoved((ids) => new Set([...ids, row.id]));
      setMessage({
        tone: 'ok',
        text: r.status === 'revoked' ? `Signed out: ${row.device}.` : `${row.device} was already signed out.`,
      });
      router.refresh();
    } else
      setMessage({
        tone: 'error',
        text:
          r.status === 'denied' ? DENIED : r.status === 'error' ? 'That device could not be signed out. Try again.' : UNREACHABLE,
      });
  }

  async function everywhere() {
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending('all');
    setMessage(null);
    const r = await revokeOtherSessionsAction().catch(() => ({ status: 'unreachable' as const }));
    if (r.status !== 'others_ended') {
      setPending(null);
      return setMessage({
        tone: 'error',
        text: r.status === 'denied' ? DENIED : r.status === 'error' ? 'Nothing was signed out. Try again.' : UNREACHABLE,
      });
    }
    // The other devices are signed out; now this one, the normal way.
    if (await signOutHere()) return window.location.assign('/sign-in');
    setPending(null);
    setConfirming(false);
    setOthersEnded(true);
    setMessage({
      tone: 'error',
      text: 'Your other devices are signed out, but this browser is still signed in: we could not reach the server. Try again.',
    });
  }

  return (
    <div aria-busy={pending !== null}>
      <ul className="divide-y divide-border rounded-md border border-border bg-surface" aria-label="Signed-in devices">
        {rows.map((row) => (
          <li key={row.id} className="grid gap-1 px-4 py-3.5">
            <span className="font-semibold break-words">
              {row.device}
              {row.current && <span className="ms-2 rounded-sm bg-surface-sunken px-2 py-0.5 text-sm">This browser</span>}
            </span>
            {row.invitationOnly && (
              <span className="text-[0.9375rem] break-words">Confirmed for one invitation: {row.invitationOnly}</span>
            )}
            <span className="text-[0.9375rem] text-text-muted">
              Signed in <When iso={row.createdAt} />
            </span>
            {!row.current && (
              <div className="mt-2">
                <Button variant="secondary" disabled={pending !== null} onClick={() => revoke(row)}>
                  {pending === row.id ? 'Signing out…' : 'Sign out'}
                  <span className="sr-only"> {row.device}</span>
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {others.length === 0 && <p className="mt-4">This is the only device signed in to your account.</p>}

      <p role="status" className={`mt-4 min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>

      <section className="mt-6" aria-labelledby="everywhere-heading">
        <h2 id="everywhere-heading" className="text-xl font-semibold">
          Sign out everywhere
        </h2>
        {confirming ? (
          <>
            <p className="mt-2 mb-4">
              This signs you out on {rows.length === 1 ? 'this browser' : `all ${rows.length} devices, including this browser`}.
              Your events and responses are not affected; you can sign in again with your email.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button disabled={pending !== null} onClick={everywhere}>
                {pending === 'all' ? 'Signing out…' : 'Yes, sign out everywhere'}
              </Button>
              <Button variant="secondary" disabled={pending !== null} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-2 mb-4">Use this if you lost a device or signed in somewhere you do not trust.</p>
            <Button variant="secondary" disabled={pending !== null} onClick={() => setConfirming(true)}>
              Sign out everywhere…
            </Button>
          </>
        )}
      </section>
    </div>
  );
}
