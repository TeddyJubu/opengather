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
export const metadata: Metadata = { title: 'System status', robots: { index: false } };

const LABEL = { ok: 'Running', down: 'Down', unknown: 'Unknown' } as const;
// A symbol as well as a color, so state never depends on color alone.
const STATE = {
  ok: { symbol: '●', className: 'text-success' },
  down: { symbol: '✕', className: 'text-danger' },
  unknown: { symbol: '?', className: 'text-text-muted' },
} as const;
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
    <>
      <h1 className="text-3xl font-semibold">System status</h1>
      <p className="mt-2">{allOk ? 'All services are running.' : 'Some services need attention.'}</p>
      <ul className="my-4 divide-y divide-border rounded-md border border-border bg-surface" aria-label="Services">
        {services.map((s) => (
          <li key={s.name} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-3.5">
            <strong>{s.name}</strong>
            <span className={`font-semibold ${STATE[s.state].className}`} data-state={s.state}>
              <span aria-hidden="true">{STATE[s.state].symbol} </span>
              {LABEL[s.state]}
            </span>
            <span className="col-span-full text-[0.9375rem] text-text-muted">{s.detail}</span>
          </li>
        ))}
      </ul>
      <p className="text-text-muted">
        Checked at <time dateTime={status.checkedAt.toISOString()}>{status.checkedAt.toISOString().slice(11, 19)} UTC</time>.
      </p>

      <h2 className="mt-8 mb-2 text-xl font-semibold">Diagnostic email</h2>
      <p className="mb-4">Queues one job; the worker sends it through the configured mail transport.</p>
      <DiagnosticEmailForm inboxUrl={mailCaptureUrl()} />
    </>
  );
}
