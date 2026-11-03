import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Settings', robots: { index: false } };

export default function SettingsPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Settings</h1>
      <ul className="mt-6 divide-y divide-border rounded-md border border-border bg-surface">
        <li className="grid gap-1 px-4 py-3.5">
          <Link href="/settings/profile" className="font-semibold">
            Profile
          </Link>
          <span className="text-[0.9375rem] text-text-muted">Your name, photo, bio, birthday and links.</span>
        </li>
        <li className="grid gap-1 px-4 py-3.5">
          <Link href="/settings/sessions" className="font-semibold">
            Signed-in devices
          </Link>
          <span className="text-[0.9375rem] text-text-muted">See where you are signed in and sign out of any of them.</span>
        </li>
        <li className="grid gap-1 px-4 py-3.5">
          <Link href="/settings/notifications" className="font-semibold">
            Notifications
          </Link>
          <span className="text-[0.9375rem] text-text-muted">Choose what we email or push to you, and mute events.</span>
        </li>
      </ul>
    </>
  );
}
