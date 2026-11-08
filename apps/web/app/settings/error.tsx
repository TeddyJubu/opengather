'use client';

import { RouteError } from '@/ui/route-error';

export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError title="Settings" reset={reset}>
      We could not load your settings. Nothing was changed. Check your connection and try again.
    </RouteError>
  );
}
