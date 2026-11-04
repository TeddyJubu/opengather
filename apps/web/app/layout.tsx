import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PRODUCT_NAME, WORKING_NAME_NOTICE } from '@/server/brand';
import { viewerKind } from '@/server/invitations';
import { myDisplay } from '@/server/settings';
import { diagnosticsVisible } from '@/server/system';
import { AppNav, type NavItem } from '@/ui/app-nav';
import { display, sans } from './fonts';
import './globals.css';

// The navigation depends on the deployment mode, which is read at request time, never at build time.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: PRODUCT_NAME, template: `%s · ${PRODUCT_NAME}` },
  description: `Open-source, self-hostable invitations and RSVPs. ${WORKING_NAME_NOTICE}`,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const items: NavItem[] = [
    { href: '/', label: 'Home' },
    ...((await viewerKind()) === 'account'
      ? [
          { href: '/account', label: 'Your events' },
          { href: '/host', label: 'Host' },
          { href: '/settings', label: 'Settings' },
        ]
      : [{ href: '/sign-in', label: 'Sign in' }]),
    ...((await diagnosticsVisible())
      ? [
          { href: '/design', label: 'Design system' },
          { href: '/system', label: 'System status' },
        ]
      : []),
  ];
  // 'system' sets no attribute, so the stylesheet's media queries follow the device (AUTH-010).
  const prefs = await myDisplay();
  const pick = (v: string) => (v === 'system' ? undefined : v);
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable}`}
      data-theme={pick(prefs.theme)}
      data-motion={pick(prefs.motion)}
      data-contrast={pick(prefs.contrast)}
    >
      <body className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-surface focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <header className="border-b border-border bg-surface">
          <div className="mx-auto flex max-w-host items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="font-display text-xl font-semibold text-text no-underline hover:text-text">
              {PRODUCT_NAME}
            </Link>
            <AppNav items={items} />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-invite flex-1 px-4 py-8 focus:outline-none">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-host px-4 py-6 text-sm text-text-muted">{WORKING_NAME_NOTICE}</footer>
      </body>
    </html>
  );
}
