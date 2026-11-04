'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface NavItem {
  href: string;
  label: string;
}

// Six or more destinations (development adds the diagnostics pages) use smaller labels on a phone so words never split.
const isCurrent = (pathname: string, href: string) => pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));

/**
 * One navigation landmark for every width: a bottom bar below 768 px (clear of the safe-area inset), inline in the
 * header from 768 px. Feature tasks add their destinations (Events, Communities, Messages, Profile, Create event).
 */
export function AppNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:pb-0"
    >
      <ul className="mx-auto flex max-w-invite md:justify-end md:gap-1">
        {items.map((item) => (
          <li key={item.href} className="flex-1 md:flex-none">
            <Link
              href={item.href}
              aria-current={isCurrent(pathname, item.href) ? 'page' : undefined}
              className={`flex min-h-14 items-center justify-center px-1 text-center md:px-3 ${items.length > 5 ? 'text-xs' : 'text-sm'} font-semibold md:text-sm text-text-muted no-underline hover:text-text aria-[current=page]:text-primary aria-[current=page]:shadow-[inset_0_3px_0_var(--og-primary)] md:min-h-11 md:aria-[current=page]:shadow-[inset_0_-3px_0_var(--og-primary)]`}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
