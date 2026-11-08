import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { codeLifetimeMinutes } from '@/server/auth';
import { viewerKind } from '@/server/invitations';
import { EmailCodeForm } from '@/ui/email-code-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

/** Only a path on this site: never another origin, never a protocol-relative URL. */
const safeNext = (v: unknown) => (typeof v === 'string' && /^\/(?![/\\])[\w\-./%?=&]*$/.test(v) ? v : '/account');

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNext((await searchParams).next);
  if ((await viewerKind()) === 'account') redirect(next);
  return (
    <>
      <h1 className="text-3xl font-semibold">Sign in or create an account</h1>
      <p className="mt-4 mb-6">
        Enter your email and we will send a 6-digit code. If you do not have an account yet, this creates one. Invitations you
        answered as a guest with the same email stay with you; nothing from other addresses is added.
      </p>
      <EmailCodeForm
        signInFields={{ createAccount: true }}
        codeMinutes={codeLifetimeMinutes()}
        submitLabel="Sign in"
        next={next}
      />
      <p className="mt-8 text-text-muted">
        Lost the link to an invitation? <Link href="/recover">Find your invitations</Link> by confirming your email again.
      </p>
    </>
  );
}
