// Shared by the AUTH-007..010 forms; the older forms keep their own copies of the same words.
// A request can reach the server and commit even though the answer never arrives, so this cannot promise nothing changed.
export const UNREACHABLE =
  'We could not confirm with the server whether this worked. Check your connection, then reload the page to see the current state before trying again.';
export const OFFLINE = 'You appear to be offline, so nothing was changed. Try again once you are back online.';
export const DENIED = 'Your session has ended, so nothing was changed. Sign in again.';
export type Message = { tone: 'ok' | 'error'; text: string } | null;
/** A rejected server-action call (network down, server gone) as a status the forms already handle. */
export const unreachable = () => ({ status: 'unreachable' as const });
