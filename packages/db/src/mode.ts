// The one deployment-mode rule, shared by loadConfig (web, worker) and the migrate CLI. It lives in the lowest package
// because @opengather/domain and @opengather/adapters both depend on @opengather/db.
export type Mode = 'development' | 'test' | 'production';
const MODES: readonly string[] = ['development', 'test', 'production'];

export function resolveMode(env: Record<string, string | undefined>): Mode {
  // Fail safe: an unset mode is production unless Node itself was started in development or test (next dev, vitest,
  // the worker's dev script). A bare `node src/main.ts` on a server therefore never falls back to loopback defaults.
  const mode = env.OPENGATHER_MODE ?? (env.NODE_ENV === 'development' || env.NODE_ENV === 'test' ? 'development' : 'production');
  if (!MODES.includes(mode)) throw new Error(`OPENGATHER_MODE must be development, test or production, not "${mode}".`);
  // A production build in a local mode would expose diagnostics and loopback defaults; only the e2e suite may opt out.
  if (
    env.NODE_ENV === 'production' &&
    mode !== 'production' &&
    !(mode === 'test' && env.OPENGATHER_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD === '1')
  ) {
    throw new Error(`OPENGATHER_MODE=${mode} is not allowed with NODE_ENV=production. Set OPENGATHER_MODE=production.`);
  }
  return mode as Mode;
}
