import { setTimeout as sleep } from 'node:timers/promises';
import { createRuntime, loadConfig, workerId } from '@cool-events/adapters';
import { WORKER, recordWorkerHeartbeat } from '@cool-events/domain';
import { registerJobs } from './jobs.ts';

const HEARTBEAT_MS = 10_000;
const STARTUP_ATTEMPTS = 30;

const rt = createRuntime(loadConfig(), 'worker');
const id = workerId();
const startedAt = new Date();
const beat = () => recordWorkerHeartbeat(rt.deps, WORKER, id, startedAt);

// The database may still be starting or migrating when the worker boots; wait for it instead of crash-looping.
for (let attempt = 1; ; attempt++) {
  try {
    await rt.ready();
    await beat();
    break;
  } catch (err) {
    if (attempt === STARTUP_ATTEMPTS) throw err;
    console.error(`[worker] startup attempt ${attempt} failed: ${String(err)}`);
    await sleep(Math.min(attempt * 1_000, 5_000));
  }
}
await registerJobs(rt);
const timer = setInterval(() => beat().catch((err: unknown) => console.error('[worker] heartbeat failed', err)), HEARTBEAT_MS);
console.log(`[worker] ready (${id}, mode=${rt.config.mode})`);

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`[worker] ${signal} received, finishing active jobs`);
  clearInterval(timer);
  try {
    await rt.close();
    process.exit(0);
  } catch (err) {
    console.error('[worker] shutdown failed', err);
    process.exit(1);
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
