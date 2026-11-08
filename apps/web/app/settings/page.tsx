import type { Metadata } from 'next';
import Link from 'next/link';
import { SECTIONS } from './sections';

export const metadata: Metadata = { title: 'Settings', robots: { index: false } };

export default function SettingsPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Settings</h1>
      <ul className="mt-6 divide-y divide-border rounded-md border border-border bg-surface">
        {SECTIONS.map((s) => (
          <li key={s.href} className="grid gap-1 px-4 py-3.5">
            <Link href={s.href} className="font-semibold">
              {s.label}
            </Link>
            <span className="text-[0.9375rem] text-text-muted">{s.about}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
