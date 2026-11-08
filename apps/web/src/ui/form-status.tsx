// Shared by the forms that call server actions. Forms with their own wording (sessions, mute, avatar) keep it.
// A request can reach the server and commit even though the answer never arrives, so this cannot promise nothing changed.
export const UNREACHABLE =
  'We could not confirm with the server whether this worked. Check your connection, then reload the page to see the current state before trying again.';
export const OFFLINE = 'You appear to be offline, so nothing was changed. Try again once you are back online.';
export const DENIED = 'Your session has ended, so nothing was changed. Sign in again.';

export type Message = { tone: 'ok' | 'error'; text: string } | null;

/** A rejected server-action call (network down, server gone) as a status the forms already handle. */
export const unreachable = () => ({ status: 'unreachable' as const });

/** The words for a refused, unanswered or otherwise failed action; `error` says what did not happen. */
export const failureText = (status: string, error: string) =>
  status === 'denied' ? DENIED : status === 'unreachable' ? UNREACHABLE : error;
export const failure = (status: string, error: string): Message => ({ tone: 'error', text: failureText(status, error) });

/** The live region a form reports its outcome in; errors are bold and red as well as worded as errors. */
export function Status({ message, className = '' }: { message: Message; className?: string }) {
  return (
    <p role="status" className={`${className} min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
      {message?.text}
    </p>
  );
}
