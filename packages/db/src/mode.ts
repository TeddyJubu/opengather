// The one deployment-mode rule, shared by loadConfig (web, worker) and the migrate CLI. It lives in the lowest package
// because @cool-events/domain and @cool-events/adapters both depend on @cool-events/db.
type Mode = 'development' | 'test' | 'production';
const MODES: readonly string[] = ['development', 'test', 'production'];

export function resolveMode(env: Record<string, string | undefined>): Mode {
  // Fail safe: an unset mode is production unless Node itself was started in development or test (next dev, vitest,
  // the worker's dev script). A bare `node src/main.ts` on a server therefore never falls back to loopback defaults.
  const mode = env.COOL_EVENTS_MODE ?? (env.NODE_ENV === 'development' || env.NODE_ENV === 'test' ? 'development' : 'production');
  if (!MODES.includes(mode)) throw new Error(`COOL_EVENTS_MODE must be development, test or production, not "${mode}".`);
  // A production build in a local mode would expose diagnostics and loopback defaults; only the e2e suite may opt out.
  if (
    env.NODE_ENV === 'production' &&
    mode !== 'production' &&
    !(mode === 'test' && env.COOL_EVENTS_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD === '1')
  ) {
    throw new Error(`COOL_EVENTS_MODE=${mode} is not allowed with NODE_ENV=production. Set COOL_EVENTS_MODE=production.`);
  }
  return mode as Mode;
}
