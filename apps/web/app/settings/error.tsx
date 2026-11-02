'use client';

import { Button } from '@/ui/primitives';

export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Settings</h1>
      <p role="alert" className="my-4 text-danger">
        We could not load your settings. Nothing was changed. Check your connection and try again.
      </p>
      <Button onClick={reset}>Try again</Button>
    </>
  );
}
