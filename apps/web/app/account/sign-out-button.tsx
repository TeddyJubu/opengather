'use client';

import { useState } from 'react';
import { Button } from '@/ui/primitives';
import { signOutHere } from '@/ui/sign-out';

export function SignOutButton() {
  const [state, setState] = useState<'idle' | 'pending' | 'failed'>('idle');
  return (
    <>
      <Button
        variant="secondary"
        disabled={state === 'pending'}
        onClick={async () => {
          setState('pending');
          if (await signOutHere()) window.location.assign('/');
          else setState('failed');
        }}
      >
        {state === 'pending' ? 'Signing out…' : 'Sign out'}
      </Button>
      <p role="status" className="mt-2 min-h-6 font-semibold text-danger">
        {state === 'failed' && 'You are still signed in: we could not reach the server. Check your connection and try again.'}
      </p>
    </>
  );
}
