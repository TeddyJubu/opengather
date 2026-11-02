'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/ui/primitives';

export function SignOutButton() {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'pending' | 'failed'>('idle');
  return (
    <>
      <Button
        variant="secondary"
        disabled={state === 'pending'}
        onClick={async () => {
          setState('pending');
          try {
            const res = await fetch('/api/auth/sign-out', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: '{}',
            });
            if (!res.ok) throw new Error(String(res.status));
            router.push('/');
            router.refresh();
          } catch {
            setState('failed');
          }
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
