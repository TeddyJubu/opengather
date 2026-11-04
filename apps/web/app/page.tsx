import Link from 'next/link';
import { PRODUCT_NAME } from '@/server/brand';
import { viewerKind } from '@/server/invitations';
import { Button } from '@/ui/primitives';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const signedIn = (await viewerKind()) === 'account';
  return (
    <>
      <h1 className="font-display text-4xl leading-tight font-semibold">{PRODUCT_NAME}</h1>
      <p className="mt-4 text-lg">An open-source, self-hostable home for invitations and RSVPs.</p>
      <p className="mt-2 text-text-muted">
        Create an event, share its link or invite people by email, and see who is coming. Guests answer with a one-time email
        code: no app, no password.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild>
          <Link href={signedIn ? '/host/new' : '/sign-in?next=%2Fhost%2Fnew'}>Create an event</Link>
        </Button>
        <Button variant="secondary" asChild>
          <Link href={signedIn ? '/account' : '/recover'}>{signedIn ? 'Your invitations' : 'Find your invitations'}</Link>
        </Button>
      </div>
      <p className="mt-8 text-sm text-text-muted">This is an early development build.</p>
    </>
  );
}
