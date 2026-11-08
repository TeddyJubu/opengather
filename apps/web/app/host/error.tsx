'use client';

import { RouteError } from '@/ui/route-error';

export default function HostError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError title="Hosting" reset={reset}>
      We could not load this page. Nothing was changed. Check your connection and try again.
    </RouteError>
  );
}
