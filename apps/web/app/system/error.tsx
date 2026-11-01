'use client';

import { Button } from '@/ui/primitives';

export default function SystemError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1 className="text-3xl font-semibold">System status</h1>
      <p role="alert" className="my-4 text-danger">
        The status check failed unexpectedly. Details are in the server log.
      </p>
      <Button onClick={reset}>Try again</Button>
    </>
  );
}
