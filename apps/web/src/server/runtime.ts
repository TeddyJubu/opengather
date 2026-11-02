import 'server-only';
import { join } from 'node:path';
import { assertPrivateStorage, createRuntime, loadConfig, type Runtime } from '@opengather/adapters';

// Survives dev hot reloads so each reload does not open a new connection pool.
const g = globalThis as typeof globalThis & { __opengatherRuntime?: Runtime };

export function runtime(): Runtime {
  if (g.__opengatherRuntime) return g.__opengatherRuntime;
  const config = loadConfig();
  // Next.js publishes these directories as files; private media must never live inside them (ADR-028).
  assertPrivateStorage(config.storageRoot, [join(process.cwd(), 'public'), join(process.cwd(), '.next')]);
  return (g.__opengatherRuntime = createRuntime(config, 'web'));
}
