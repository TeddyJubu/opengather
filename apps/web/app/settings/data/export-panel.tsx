'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/ui/primitives';
import { requestExportAction } from '../actions';
import { DENIED, OFFLINE, UNREACHABLE, unreachable, type Message } from '../form-messages';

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
    const r = await requestExportAction().catch(unreachable);
    setPending(false);
    if (r.status === 'queued') {
      setMessage({ tone: 'ok', text: 'Your file is being prepared.' });
      return router.refresh();
    }
    setMessage({
      tone: 'error',
      text: r.status === 'denied' ? DENIED : r.status === 'error' ? 'Nothing was requested. Try again.' : UNREACHABLE,
    });
  }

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
      <p role="status" className={`min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
    </div>
  );
}
