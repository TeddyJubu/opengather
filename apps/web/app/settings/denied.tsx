import Link from 'next/link';
import { ForbiddenError } from '@/server/settings';

/**
 * A settings page's own refusal. The layout normally answers first (guest message or sign-in redirect), but it renders
 * in parallel with the page, so a session that ends in between lands here instead of on an error page.
 */
export function deniedOr<T>(load: Promise<T>): Promise<T | null> {
  return load.catch((err: unknown) => {
    if (err instanceof ForbiddenError) return null;
    throw err;
  });
}

export function Denied() {
  return (
    <p role="alert" className="font-semibold">
      Your session has ended. <Link href="/sign-in">Sign in again</Link> to manage your settings.
    </p>
  );
}
