import Link from 'next/link';

/**
 * A settings page's own refusal. The layout normally answers first (guest message or sign-in redirect), but it renders
 * in parallel with the page, so a session that ends in between lands here instead of on an error page.
 */
export function Denied() {
  return (
    <p role="alert" className="font-semibold">
      Your session has ended. <Link href="/sign-in">Sign in again</Link> to manage your settings.
    </p>
  );
}
