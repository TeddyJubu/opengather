import 'server-only';
import { createRuntime, loadConfig, type Runtime } from '@opengather/adapters';
import { ANONYMOUS, type Actor } from '@opengather/domain';

// Survives dev hot reloads so each reload does not open a new connection pool.
const g = globalThis as typeof globalThis & { __opengatherRuntime?: Runtime };

export function runtime(): Runtime {
  return (g.__opengatherRuntime ??= createRuntime(loadConfig(), 'web'));
}

// ponytail: no authentication exists until P1, so every request is anonymous.
export function currentActor(): Actor {
  return ANONYMOUS;
}
