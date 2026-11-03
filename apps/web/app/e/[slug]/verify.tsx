'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmailCodeForm } from '@/ui/email-code-form';

/** `open`: an unlisted or public event, where anyone with the link may answer, not only invited addresses. */
export function VerifyInvitation({ slug, codeMinutes, open = false }: { slug: string; codeMinutes: number; open?: boolean }) {
  const router = useRouter();
  const [notInvited, setNotInvited] = useState<string | null>(null);
  return (
    <>
      {notInvited && (
        <div role="alert" className="mb-4 rounded-md border-2 border-danger bg-surface p-4">
          <p className="font-semibold">We could not find an invitation for {notInvited} at this link.</p>
          <p className="mt-1">Use the email address the invitation was sent to. If you think this is a mistake, ask the host.</p>
        </div>
      )}
      <EmailCodeForm
        signInFields={{ guestEvent: slug }}
        codeMinutes={codeMinutes}
        emailLabel={open ? 'Your email address' : 'The email address this invitation was sent to'}
        submitLabel={open ? 'Confirm email' : 'Confirm and open invitation'}
        onVerified={() => router.refresh()}
        onNotInvited={setNotInvited}
      />
    </>
  );
}
