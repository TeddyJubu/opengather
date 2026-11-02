'use client';

import { Button } from '@/ui/primitives';

export default function InvitationError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1 className="text-3xl font-semibold">We couldn’t load this invitation</h1>
      <p role="alert" className="my-4 text-danger">
        Something went wrong on our side. Your earlier responses are safe.
      </p>
      <Button onClick={reset}>Try again</Button>
    </>
  );
}
