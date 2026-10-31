'use client';

import { useActionState } from 'react';
import { sendDiagnosticEmail, type DiagnosticEmailState } from './actions';

const IDLE: DiagnosticEmailState = { status: 'idle' };

export function DiagnosticEmailForm({ inboxUrl }: { inboxUrl: string | null }) {
  const [state, action, pending] = useActionState(sendDiagnosticEmail, IDLE);
  return (
    <form action={action}>
      <button type="submit" disabled={pending}>
        {pending ? 'Queuing…' : 'Send diagnostic email'}
      </button>
      <p className="result" role="status" data-tone={state.status === 'error' ? 'error' : undefined}>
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
