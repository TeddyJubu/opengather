'use client';

import { RouteError } from '@/ui/route-error';

export default function SystemError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError title="System status" reset={reset}>
      The status check failed unexpectedly. Details are in the server log.
    </RouteError>
  );
}
