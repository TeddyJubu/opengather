'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { failure, OFFLINE, Status, unreachable, type Message } from '@/ui/form-status';
import { Button } from '@/ui/primitives';
import { requestExportAction } from '../actions';

type Status =
  { state: 'none' | 'queued' | 'failed' | 'expired' } | { state: 'ready'; id: string; byteSize: number; expiresAt: string };

const STATE_TEXT = {
  none: null,
  queued: 'Your file is being prepared. This usually takes under a minute.',
  failed: 'We could not prepare your file. Ask again; nothing about your account changed.',
  expired: 'Your last file has expired. Ask for a new one.',
} as const;

export function ExportPanel({ status }: { status: Status }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function request() {
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    setMessage(null);
    const r = await requestExportAction().catch(unreachable);
    setPending(false);
    if (r.status === 'queued') {
      setMessage({ tone: 'ok', text: 'Your file is being prepared.' });
      return router.refresh();
    }
    setMessage(failure(r.status, 'Nothing was requested. Try again.'));
  }

  // The server state is the authority on the export's lifecycle. The optimistic "being prepared" note is announced only
  // while no authoritative text exists yet (state none); once the refresh lands on queued/ready/expired/failed, that text
  // speaks, so the note is suppressed instead of duplicating it or lingering beside the download link. Errors always show.
  const shown = message?.tone === 'ok' && status.state !== 'none' ? null : message;

  return (
    <div className="grid gap-3" aria-busy={pending}>
      {status.state === 'ready' ? (
        <p>
          <a href={`/api/v1/me/export/${status.id}`} download className="font-semibold">
            Download your data ({Math.max(1, Math.round(status.byteSize / 1024))} KB)
          </a>
          <span className="block text-[0.9375rem] text-text-muted">
            Available until{' '}
            {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(status.expiresAt))}.
          </span>
        </p>
      ) : (
        STATE_TEXT[status.state] && <p>{STATE_TEXT[status.state]}</p>
      )}
      <div>
        {/* Distinct keys: two different controls, so the colour transition never morphs one into the other. */}
        {status.state === 'queued' ? (
          <Button key="check" variant="secondary" onClick={() => router.refresh()}>
            Check again
          </Button>
        ) : (
          <Button key="request" variant={status.state === 'ready' ? 'secondary' : 'primary'} disabled={pending} onClick={request}>
            {pending ? 'Requesting…' : status.state === 'ready' ? 'Prepare a fresh copy' : 'Prepare my data'}
          </Button>
        )}
      </div>
      <Status message={shown} />
    </div>
  );
}
