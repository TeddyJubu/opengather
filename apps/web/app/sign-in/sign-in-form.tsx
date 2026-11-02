'use client';

import { useRouter } from 'next/navigation';
import { EmailCodeForm } from '@/ui/email-code-form';

export function SignInForm() {
  const router = useRouter();
  return (
    <EmailCodeForm
      signInFields={{ createAccount: true }}
      submitLabel="Sign in"
      onVerified={() => {
        router.push('/account');
        router.refresh();
      }}
    />
  );
}
