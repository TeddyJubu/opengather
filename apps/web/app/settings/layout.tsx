import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { viewerKind } from '@/server/invitations';

export const dynamic = 'force-dynamic';

const SECTIONS = [
  { href: '/settings/profile', label: 'Profile' },
  { href: '/settings/sessions', label: 'Signed-in devices' },
  { href: '/settings/notifications', label: 'Notifications' },
  { href: '/settings/display', label: 'Display' },
  { href: '/settings/blocks', label: 'Blocked people' },
  { href: '/settings/data', label: 'Your data' },
];

// The experience only: layouts render in parallel with their page, so every page's data call is authorized itself.
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const kind = await viewerKind();
  if (kind === 'anonymous' || kind === 'system') redirect('/sign-in');
  if (kind === 'guest')
    return (
      <>
        <h1 className="text-3xl font-semibold">Settings need an account</h1>
        <p className="mt-4 mb-6">
          This browser is confirmed for one invitation only, which does not include account settings. Sign in with your email to
          manage your profile, devices and notifications.
        </p>
        <Link href="/sign-in">Sign in or create an account</Link>
      </>
    );
  return (
    <>
      <nav aria-label="Settings" className="mb-6">
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {SECTIONS.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="font-semibold">
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </>
  );
}
