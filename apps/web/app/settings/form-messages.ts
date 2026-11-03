// Shared by the AUTH-007..010 forms; the older forms keep their own copies of the same words.
export const UNREACHABLE = 'We could not reach the server, so nothing was changed. Check your connection and try again.';
export const OFFLINE = 'You appear to be offline, so nothing was changed. Try again once you are back online.';
export const DENIED = 'Your session has ended, so nothing was changed. Sign in again.';
export type Message = { tone: 'ok' | 'error'; text: string } | null;
/** A rejected server-action call (network down, server gone) as a status the forms already handle. */
export const unreachable = () => ({ status: 'unreachable' as const });
