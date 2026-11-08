import 'server-only';
import { join } from 'node:path';
import { assertPrivateStorage, createRuntime, loadConfig, type Runtime } from '@cool-events/adapters';

// Survives dev hot reloads so each reload does not open a new connection pool.
const g = globalThis as typeof globalThis & { __coolEventsRuntime?: Runtime };

export function runtime(): Runtime {
  if (g.__coolEventsRuntime) return g.__coolEventsRuntime;
  const config = loadConfig();
  // Next.js publishes these directories as files; private media must never live inside them (ADR-028).
  assertPrivateStorage(config.storageRoot, [join(process.cwd(), 'public'), join(process.cwd(), '.next')]);
  return (g.__coolEventsRuntime = createRuntime(config, 'web'));
}
