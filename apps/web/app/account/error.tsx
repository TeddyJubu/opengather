'use client';

import { RouteError } from '@/ui/route-error';

export default function AccountError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError title="Your events" reset={reset}>
      You are signed in, but we could not load your invitations. Your responses are safe.
    </RouteError>
  );
}
