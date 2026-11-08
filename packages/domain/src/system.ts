import { latestWorkerHeartbeat, ping, upsertWorkerHeartbeat, type Db } from '@cool-events/db';
import type { Actor } from './actor.ts';
import { PRODUCT_NAME } from './brand.ts';
import { authorize, type DeploymentMode } from './policy.ts';
import type { ImageProcessor, MediaStorage } from './avatar.ts';
import type { AuthLimits, EmailPort, JobQueue, SignInCodes, Transaction } from './ports.ts';

export interface SystemDeps {
  db: Db;
  email: EmailPort;
  jobs: JobQueue;
  /** ADR-023: business rows and their jobs commit together. */
  transaction: Transaction;
  signInCodes: SignInCodes;
  /** AUTH-005: private media bytes, and the decoder the worker re-encodes uploads with. */
  storage: MediaStorage;
  images: ImageProcessor;
  authLimits: AuthLimits;
  mode: DeploymentMode;
  now: () => Date;
  /** publicUrl: the origin links in emails point at (PUBLIC_URL). */
  mail: { from: string; diagnosticRecipient: string; publicUrl: string };
}

export const DIAGNOSTIC_EMAIL_JOB = 'system-diagnostic-email';
export const WORKER_STALE_AFTER_MS = 30_000;

export type ServiceState = 'ok' | 'down';

export interface SystemStatus {
  checkedAt: Date;
  database: ServiceState;
  worker: { state: ServiceState | 'unknown'; lastSeenAt: Date | null };
  email: ServiceState;
}

async function databaseUp(db: Db): Promise<boolean> {
  try {
    await ping(db);
    return true;
  } catch {
    return false;
  }
}

/** Public liveness: discloses only up/degraded, no component detail. */
export async function checkHealth(deps: Pick<SystemDeps, 'db'>): Promise<'ok' | 'degraded'> {
  return (await databaseUp(deps.db)) ? 'ok' : 'degraded';
}

export async function getSystemStatus(deps: SystemDeps, actor: Actor): Promise<SystemStatus> {
  authorize(actor, 'system.viewDiagnostics', deps.mode);
  const checkedAt = deps.now();
  const [dbUp, emailUp] = await Promise.all([databaseUp(deps.db), deps.email.verify()]);
  let worker: SystemStatus['worker'] = { state: 'unknown', lastSeenAt: null };
  if (dbUp) {
    const beat = await latestWorkerHeartbeat(deps.db);
    const fresh = beat !== null && checkedAt.getTime() - beat.lastSeenAt.getTime() < WORKER_STALE_AFTER_MS;
    worker = { state: fresh ? 'ok' : 'down', lastSeenAt: beat?.lastSeenAt ?? null };
  }
  return { checkedAt, database: dbUp ? 'ok' : 'down', worker, email: emailUp ? 'ok' : 'down' };
}

export async function recordWorkerHeartbeat(deps: SystemDeps, actor: Actor, workerId: string, startedAt: Date): Promise<void> {
  authorize(actor, 'system.recordHeartbeat', deps.mode);
  await upsertWorkerHeartbeat(deps.db, workerId, startedAt, deps.now());
}

/** Web command: the success response means the job row is committed, not that mail was delivered. */
export async function requestDiagnosticEmail(deps: SystemDeps, actor: Actor): Promise<{ jobId: string }> {
  authorize(actor, 'system.sendDiagnosticEmail', deps.mode);
  const jobId = await deps.jobs.enqueue(DIAGNOSTIC_EMAIL_JOB, { requestedAt: deps.now().toISOString() });
  return { jobId };
}

/** Worker handler: re-checks policy at send time; the stable Message-ID lets retries be recognised as duplicates. */
export async function deliverDiagnosticEmail(deps: SystemDeps, actor: Actor, jobId: string): Promise<void> {
  authorize(actor, 'system.sendDiagnosticEmail', deps.mode);
  await deps.email.send({
    to: deps.mail.diagnosticRecipient,
    subject: `${PRODUCT_NAME} diagnostic email`,
    text: `This message confirms the worker can reach the configured mail transport.\nJob: ${jobId}\n`,
    messageId: `<diagnostic-${jobId}@cool-events.invalid>`,
  });
}
