import 'server-only';
import { headers } from 'next/headers';
import { authHttp } from '@cool-events/adapters';
import { resolveSession, type Actor } from '@cool-events/domain';
import { runtime } from './runtime';

/** Better Auth's HTTP endpoints, mounted at /api/auth. Its own hooks enforce the endpoint allowlist (ADR-024). */
export const authHandler = (req: Request) => authHttp(runtime().auth, runtime().deps, req);

/** The configured sign-in code lifetime, for the "expires in" hint. */
export const codeLifetimeMinutes = () => Math.max(1, Math.round(runtime().config.authLimits.codeTtlSeconds / 60));

/** The actor and session for this request, from the session cookie. Never from a request field. */
export async function currentSession() {
  const rt = runtime();
  return resolveSession(rt.deps, await rt.auth.api.getSession({ headers: await headers() }));
}

export async function currentActor(): Promise<Actor> {
  return (await currentSession()).actor;
}
