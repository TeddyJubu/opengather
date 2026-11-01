'use client';

import { useActionState } from 'react';
import { Button } from '@/ui/primitives';
import { sendDiagnosticEmail, type DiagnosticEmailState } from './actions';

const IDLE: DiagnosticEmailState = { status: 'idle' };

export function DiagnosticEmailForm({ inboxUrl }: { inboxUrl: string | null }) {
  const [state, action, pending] = useActionState(sendDiagnosticEmail, IDLE);
  return (
    <form action={action}>
      <Button type="submit" disabled={pending}>
        {pending ? 'Queuing…' : 'Send diagnostic email'}
      </Button>
      <p className={`mt-3 min-h-6 ${state.status === 'error' ? 'text-danger' : ''}`} role="status">
        {state.status === 'queued' && (
          <>
            Queued job <code>{state.jobId}</code>.{' '}
            {inboxUrl ? <a href={inboxUrl}>Open the local inbox</a> : 'Check the configured mailbox.'}
          </>
        )}
        {state.status === 'error' && state.message}
      </p>
    </form>
  );
}
