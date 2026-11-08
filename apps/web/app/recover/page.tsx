import type { Metadata } from 'next';
import { codeLifetimeMinutes } from '@/server/auth';
import { unlessForbidden } from '@/server/guard';
import { myRecoverableInvitations } from '@/server/settings';
import { EmailCodeForm } from '@/ui/email-code-form';
import { RecoverList } from './recover-list';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Find your invitations', robots: { index: false } };

export default async function RecoverPage() {
  // Only a session that just proved its address with a code (an unscoped one) may list invitations. A link-scoped guest
  // session or a visitor sees the code form; a forwarded invite link never opens this list.
  const invitations = await unlessForbidden(myRecoverableInvitations());
  return (
    <>
      <h1 className="text-3xl font-semibold">Find your invitations</h1>
      {invitations ? (
        <RecoverList items={invitations.map((i) => ({ ...i, startsAt: i.startsAt?.toISOString() ?? null }))} />
      ) : (
        <>
          <p className="mt-4 mb-6">
            Lost the link to an invitation? Confirm your email with a 6-digit code and we will list every event that address is
            invited to. A forwarded link is not enough on its own.
          </p>
          <EmailCodeForm signInFields={{}} codeMinutes={codeLifetimeMinutes()} submitLabel="Confirm email" />
        </>
      )}
    </>
  );
}
