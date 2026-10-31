import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  ForbiddenError,
  WORKER_STALE_AFTER_MS,
  loadSystemStatus,
  mailCaptureUrl,
  type ServiceState,
  type SystemStatus,
} from '@/server/system';
import { DiagnosticEmailForm } from './diagnostic-email-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'System status · OpenGather', robots: { index: false } };

const LABEL = { ok: 'Running', down: 'Down', unknown: 'Unknown' } as const;
const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function workerDetail({ worker, checkedAt }: SystemStatus): string {
  if (worker.state === 'unknown') return 'Cannot read worker heartbeats while the database is down.';
  if (!worker.lastSeenAt) return 'No heartbeat recorded yet. Start the worker with pnpm dev.';
  const seconds = Math.round((worker.lastSeenAt.getTime() - checkedAt.getTime()) / 1000);
  const when = ago.format(seconds, 'second');
  return worker.state === 'ok'
    ? `Last heartbeat ${when}.`
    : `Last heartbeat ${when}; a worker is considered stopped after ${WORKER_STALE_AFTER_MS / 1000} seconds.`;
}

export default async function SystemPage() {
  let status: SystemStatus;
  try {
    status = await loadSystemStatus();
  } catch (err) {
    if (err instanceof ForbiddenError) notFound();
    throw err;
  }

  const services: { name: string; state: ServiceState | 'unknown'; detail: string }[] = [
    { name: 'Web app', state: 'ok', detail: 'Serving this page.' },
    {
      name: 'Database',
      state: status.database,
      detail: status.database === 'ok' ? 'PostgreSQL accepted a query.' : 'PostgreSQL did not respond. Run pnpm infra:up.',
    },
    { name: 'Worker', state: status.worker.state, detail: workerDetail(status) },
    {
      name: 'Email capture',
      state: status.email,
      detail: status.email === 'ok' ? 'The SMTP transport accepted a connection.' : 'The SMTP transport refused the connection.',
    },
  ];
  const allOk = services.every((s) => s.state === 'ok');

  return (
    <main>
      <h1>System status</h1>
      <p>{allOk ? 'All services are running.' : 'Some services need attention.'}</p>
      <ul className="services" aria-label="Services">
        {services.map((s) => (
          <li key={s.name}>
            <strong>{s.name}</strong>
            <span className="state" data-state={s.state}>
              {LABEL[s.state]}
            </span>
            <span className="detail">{s.detail}</span>
          </li>
        ))}
      </ul>
      <p className="muted">
        Checked at <time dateTime={status.checkedAt.toISOString()}>{status.checkedAt.toISOString().slice(11, 19)} UTC</time>.
      </p>

      <h2>Diagnostic email</h2>
      <p>Queues one job; the worker sends it through the configured mail transport.</p>
      <DiagnosticEmailForm inboxUrl={mailCaptureUrl()} />
    </main>
  );
}
