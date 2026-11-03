import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Account deleted', robots: { index: false } };

export default function AccountDeletedPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Your account is being deleted</h1>
      <p className="mt-4 mb-6">
        You are signed out on every device. Your data is removed within a few minutes. If you are invited to an event later, you
        can still reply with your email.
      </p>
      <Link href="/">Go to the home page</Link>
    </>
  );
}
