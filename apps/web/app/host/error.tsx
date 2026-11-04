'use client';

import { Button } from '@/ui/primitives';

export default function HostError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Hosting</h1>
      <p role="alert" className="my-4 text-danger">
        We could not load this page. Nothing was changed. Check your connection and try again.
      </p>
      <Button onClick={reset}>Try again</Button>
    </>
  );
}
