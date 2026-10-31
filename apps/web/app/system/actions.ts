'use server';

import { ForbiddenError, queueDiagnosticEmail } from '@/server/system';

export type DiagnosticEmailState =
  | { status: 'idle' }
  | { status: 'queued'; jobId: string }
  | { status: 'error'; message: string };

export async function sendDiagnosticEmail(): Promise<DiagnosticEmailState> {
  try {
    const { jobId } = await queueDiagnosticEmail();
    return { status: 'queued', jobId };
  } catch (err) {
    if (err instanceof ForbiddenError) return { status: 'error', message: 'Diagnostics are not available in this deployment.' };
    console.error('[system] diagnostic email could not be queued', err);
    return { status: 'error', message: 'The email could not be queued. Check that the database is running, then try again.' };
  }
}
