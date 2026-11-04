'use client';

import { useRouter } from 'next/navigation';
import { EmailCodeForm } from '@/ui/email-code-form';

export function SignInForm({ codeMinutes, next }: { codeMinutes: number; next: string }) {
  const router = useRouter();
  return (
    <EmailCodeForm
      signInFields={{ createAccount: true }}
      codeMinutes={codeMinutes}
      submitLabel="Sign in"
      onVerified={() => {
        router.push(next);
        router.refresh();
      }}
    />
  );
}
