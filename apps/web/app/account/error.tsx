'use client';

import { Button } from '@/ui/primitives';

export default function AccountError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Your events</h1>
      <p role="alert" className="my-4 text-danger">
        You are signed in, but we could not load your invitations. Your responses are safe.
      </p>
      <Button onClick={reset}>Try again</Button>
    </>
  );
}
