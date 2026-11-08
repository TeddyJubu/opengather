'use client';

import { RouteError } from '@/ui/route-error';

export default function InvitationError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError title="We couldn’t load this invitation" reset={reset}>
      Something went wrong on our side. Your earlier responses are safe.
    </RouteError>
  );
}
