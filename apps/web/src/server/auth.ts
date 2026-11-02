import 'server-only';
import { headers } from 'next/headers';
import { sessionActor, type Actor } from '@opengather/domain';
import { runtime } from './runtime';

/** Better Auth's HTTP endpoints, mounted at /api/auth. Its own hooks enforce the endpoint allowlist (ADR-024). */
export const authHandler = (req: Request) => runtime().auth.handler(req);

/** The actor for this request, from the session cookie. Never from a request field. */
export async function currentActor(): Promise<Actor> {
  return sessionActor(await runtime().auth.api.getSession({ headers: await headers() }));
}
