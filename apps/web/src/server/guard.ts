import 'server-only';
import { ForbiddenError } from '@cool-events/domain';

export type Failure = { status: 'denied' | 'error' };

// A server action is a public POST endpoint: its arguments are checked here, whatever the TypeScript types claim.
export const isString = (v: unknown): v is string => typeof v === 'string';

/** Logs only the error class and code: a driver error can quote private values in its message. */
export function logFailure(label: string, err: unknown) {
  console.error(label, err instanceof Error ? err.name : 'unknown', (err as { code?: unknown }).code ?? '');
}

/** A server action's body, with a refusal or an unexpected failure turned into a status the form shows. */
export const guardFor =
  (scope: string) =>
  async <T>(label: string, fn: () => Promise<T>): Promise<T | Failure> => {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ForbiddenError) return { status: 'denied' };
      logFailure(`[${scope}] ${label} failed`, err);
      return { status: 'error' };
    }
  };

/** The load's result, or null when the domain refused it, for pages that show their own refusal or a 404. */
export function unlessForbidden<T>(load: Promise<T>): Promise<T | null> {
  return load.catch((err: unknown) => {
    if (err instanceof ForbiddenError) return null;
    throw err;
  });
}
