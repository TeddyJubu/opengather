'use client';

import { useRouter } from 'next/navigation';
import { EmailCodeForm } from '@/ui/email-code-form';

export function SignInForm({ codeMinutes }: { codeMinutes: number }) {
  const router = useRouter();
  return (
    <EmailCodeForm
      signInFields={{ createAccount: true }}
      codeMinutes={codeMinutes}
      submitLabel="Sign in"
      onVerified={() => {
        router.push('/account');
        router.refresh();
      }}
    />
  );
}
