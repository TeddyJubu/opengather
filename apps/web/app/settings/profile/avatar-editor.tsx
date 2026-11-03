'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AvatarStatus } from '@/server/settings';
import { Button } from '@/ui/primitives';

const FAILED: Record<NonNullable<AvatarStatus['failed']>, string> = {
  undecodable: 'We could not read that file as a photo, so it was not used.',
  unsupported_format: 'That file is not a JPEG, PNG or WebP photo, so it was not used.',
  too_many_pixels: 'That photo has more than 40 megapixels, so it was not used. Try a smaller copy.',
  stalled: 'Your last photo did not finish processing, so it was not used. Try again.',
};
const UPLOAD: Record<string, string> = {
  unsupported: 'Choose a JPEG, PNG or WebP photo. Other files, including SVG and GIF, are not accepted.',
  too_large: 'That file is over 15 MB. Choose a smaller photo.',
  rate_limited: 'You have uploaded many photos in the last hour. Try again later.',
  no_profile: 'Save your profile first, then add a photo.',
  denied: 'Your session has ended, so the photo was not uploaded. Sign in again.',
  error: 'The photo could not be uploaded. Try again.',
};
// Poll the page while the worker processes the photo: every 2 s for the first 30 s, then every 10 s until the server
// reports it ready, refused or stalled (after 10 minutes), so a slow or retried job never leaves the page stuck.
const POLL_MS = 2000;
const POLL_TIMES = 15;
const SLOW_POLL_MS = 10_000;

type Message = { tone: 'ok' | 'error'; text: string } | null;

export function AvatarEditor({ status, maxBytes }: { status: AvatarStatus | null; maxBytes: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const polls = useRef(0);
  const [pending, setPending] = useState<'upload' | 'remove' | null>(null);
  const [message, setMessage] = useState<Message>(null);
  // The upload this page sent. Its outcome is read from the server's status, so the message can never go stale.
  const [uploaded, setUploaded] = useState<string | null>(null);

  useEffect(() => {
    if (!status?.pending) return;
    const t = setTimeout(
      () => {
        polls.current += 1;
        router.refresh();
      },
      polls.current < POLL_TIMES ? POLL_MS : SLOW_POLL_MS,
    );
    return () => clearTimeout(t);
  }, [status, router]);

  if (!status) return <p className="text-text-muted">Save your profile first, then you can add a photo.</p>;

  async function upload(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    // A new attempt replaces any earlier success, so "Photo updated." can only ever describe this one.
    setUploaded(null);
    const file = input.current?.files?.[0];
    if (!file) return setMessage({ tone: 'error', text: 'Choose a photo first.' });
    // A size hint only; the server enforces the limit and checks the bytes themselves.
    if (file.size > maxBytes) return setMessage({ tone: 'error', text: UPLOAD.too_large! });
    if (!navigator.onLine)
      return setMessage({
        tone: 'error',
        text: 'You appear to be offline, so the photo was not uploaded. Try again once you are back online.',
      });
    setPending('upload');
    setMessage(null);
    try {
      const res = await fetch('/api/v1/me/avatar', { method: 'POST', body: file });
      const { status: s, assetId } = (await res.json()) as { status: string; assetId?: string };
      if (s === 'processing') {
        polls.current = 0;
        setUploaded(assetId ?? null);
        if (input.current) input.current.value = '';
        router.refresh();
      } else setMessage({ tone: 'error', text: UPLOAD[s] ?? UPLOAD.error! });
    } catch {
      setMessage({
        tone: 'error',
        text: 'We could not reach the server, so the photo was not uploaded. Check your connection and try again.',
      });
    } finally {
      setPending(null);
    }
  }

  async function remove() {
    if (pending) return;
    setUploaded(null);
    if (!navigator.onLine)
      return setMessage({
        tone: 'error',
        text: 'You appear to be offline, so your photo was not removed. Try again once you are back online.',
      });
    setPending('remove');
    setMessage(null);
    try {
      const res = await fetch('/api/v1/me/avatar', { method: 'DELETE' });
      const { status: s } = (await res.json()) as { status: string };
      if (s === 'removed') {
        setUploaded(null);
        setMessage({ tone: 'ok', text: 'Photo removed.' });
        router.refresh();
      } else setMessage({ tone: 'error', text: s === 'denied' ? UPLOAD.denied! : 'Your photo could not be removed. Try again.' });
    } catch {
      setMessage({
        tone: 'error',
        text: 'We could not reach the server, so your photo was not removed. Check your connection and try again.',
      });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-4" aria-busy={pending !== null || status.pending}>
      <div className="flex items-center gap-4">
        {status.current ? (
          // eslint-disable-next-line @next/next/no-img-element -- a private, per-owner image: never through the optimiser
          <img
            src={`/api/v1/me/avatar/${status.current}`}
            alt="Your profile photo"
            width={96}
            height={96}
            className="size-24 rounded-full border border-border object-cover"
          />
        ) : (
          <div aria-hidden="true" className="size-24 rounded-full border border-dashed border-border-strong bg-surface-sunken" />
        )}
        <p>{status.current ? 'This is your current photo.' : 'No photo yet.'}</p>
      </div>
      {status.pending && (
        <p role="status" className="font-semibold">
          Processing your photo… This page updates when it is ready.
        </p>
      )}
      {status.failed && !status.pending && (
        <p role="alert" className="font-semibold text-danger">
          {FAILED[status.failed]} {status.current ? 'Your previous photo is unchanged.' : ''}
        </p>
      )}
      <form onSubmit={upload} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor="avatar-file" className="font-semibold">
            {status.current ? 'Choose a new photo' : 'Choose a photo'}
          </label>
          <p id="avatar-file-hint" className="text-sm text-text-muted">
            JPEG, PNG or WebP, up to 15 MB. We crop it to a square and remove location and camera details.
          </p>
          <input
            ref={input}
            id="avatar-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby="avatar-file-hint"
            className="min-h-11 w-full text-text file:me-3 file:min-h-11 file:rounded-sm file:border file:border-border-strong file:bg-surface file:px-4 file:font-semibold file:text-text"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending !== null}>
            {pending === 'upload' ? 'Uploading…' : 'Upload photo'}
          </Button>
          {status.current && (
            <Button variant="secondary" disabled={pending !== null} onClick={remove}>
              {pending === 'remove' ? 'Removing…' : 'Remove photo'}
            </Button>
          )}
        </div>
      </form>
      <p role="status" className={`min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.tone !== 'error' && uploaded && status.current === uploaded ? 'Photo updated.' : message?.text}
      </p>
    </div>
  );
}
