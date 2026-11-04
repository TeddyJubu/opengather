'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { ErrorSummary, type FieldError } from './error-summary';
import { Button, TextField } from './primitives';

type Reply = { status: number; code?: string; message?: string; retryAfter: number } | 'offline';

// Talks to the auth endpoints directly. Every state is explicit: a timeout or network failure never reads as success.
async function post(path: string, body: object): Promise<Reply> {
  if (!navigator.onLine) return 'offline';
  try {
    const res = await fetch(`/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    return {
      status: res.status,
      code: data?.code,
      message: data?.message,
      retryAfter: Number(res.headers.get('x-retry-after')) || 0,
    };
  } catch {
    return 'offline';
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OFFLINE = 'You appear to be offline. Check your connection, then try again. Nothing was lost.';
const wait = (s: number) => `Please wait ${s} second${s === 1 ? '' : 's'} before asking for another code.`;

export interface EmailCodeFormProps {
  /**
   * Added to the sign-in request: the invitation link it names, or the explicit choice to create an account. Neither
   * (AUTH-009 recovery) proves the address only: an unscoped guest session, or the existing account.
   */
  signInFields: { guestEvent: string } | { createAccount: true } | Record<string, never>;
  /** The server's configured code lifetime (AUTH_CODE_TTL_SECONDS), so the hint never contradicts it. */
  codeMinutes: number;
  emailLabel?: ReactNode;
  submitLabel: string;
  /** Called after the server set the session cookie. */
  onVerified: () => void;
  /** Called when the address verified but holds no invitation for this link. */
  onNotInvited?: (email: string) => void;
}

export function EmailCodeForm({
  signInFields,
  codeMinutes,
  emailLabel = 'Email address',
  submitLabel,
  onVerified,
  onNotInvited,
}: EmailCodeFormProps) {
  const id = useId();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [notice, setNotice] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const emailId = `${id}-email`;
  const codeId = `${id}-code`;

  const fail = (fieldId: string, message: string) => {
    setFieldError({ fieldId, message });
    setNotice(null);
    setAttempt((n) => n + 1);
  };

  async function requestCode(address: string) {
    const r = await post('/email-otp/send-verification-otp', { email: address, type: 'sign-in' });
    if (r === 'offline') return setNotice({ tone: 'error', text: OFFLINE });
    if (r.status === 200) {
      setStep('code');
      setCode('');
      return setNotice({
        tone: 'info',
        text: `We sent a 6-digit code to ${address}. It expires in ${codeMinutes} minute${codeMinutes === 1 ? '' : 's'}.`,
      });
    }
    if (r.status === 429) return setNotice({ tone: 'error', text: wait(r.retryAfter || 60) });
    if (r.status === 400) return fail(emailId, 'Enter a valid email address, like name@example.com.');
    setNotice({ tone: 'error', text: 'We could not send a code just now, and nothing was sent. Try again in a moment.' });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setFieldError(null);
    const address = email.trim();
    if (step === 'email') {
      if (!EMAIL.test(address)) return fail(emailId, 'Enter a valid email address, like name@example.com.');
      setPending(true);
      await requestCode(address);
      return setPending(false);
    }
    const otp = code.replace(/\s/g, '');
    if (!/^\d{6}$/.test(otp)) return fail(codeId, 'Enter the 6-digit code from the email.');
    setPending(true);
    const r = await post('/sign-in/email-otp', { email: address, otp, ...signInFields });
    setPending(false);
    if (r === 'offline') return setNotice({ tone: 'error', text: OFFLINE });
    if (r.status === 200) {
      setNotice({ tone: 'info', text: 'Email confirmed.' });
      return onVerified();
    }
    if (r.code === 'TOO_MANY_ATTEMPTS') return fail(codeId, 'Too many tries for this code. Ask for a new code below.');
    // Only the server's NO_INVITATION code means "not on the list"; any other refusal (a foreign origin, say) is an error.
    if (r.status === 403 && r.code === 'NO_INVITATION' && onNotInvited) {
      setNotice(null);
      return onNotInvited(address);
    }
    if (r.status === 429)
      return setNotice({ tone: 'error', text: 'Too many tries from this network. Wait a minute, then try again.' });
    if (r.status === 400)
      return fail(codeId, 'That code is not right or has expired. Check the newest email, or ask for a new code.');
    setNotice({ tone: 'error', text: 'Something went wrong on our side. Your code may still work; try again.' });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4" aria-busy={pending}>
      {fieldError && <ErrorSummary errors={[fieldError]} focusKey={attempt} />}
      {step === 'email' ? (
        <TextField
          id={emailId}
          label={emailLabel}
          hint="We will email you a 6-digit code. No password needed."
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError?.fieldId === emailId ? fieldError.message : undefined}
        />
      ) : (
        <TextField
          id={codeId}
          label="6-digit code"
          hint={`Sent to ${email.trim()}.`}
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={7}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          error={fieldError?.fieldId === codeId ? fieldError.message : undefined}
        />
      )}
      <p role="status" className={`min-h-6 ${notice?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {notice?.text}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (step === 'email' ? 'Sending code…' : 'Checking…') : step === 'email' ? 'Email me a code' : submitLabel}
        </Button>
        {step === 'code' && (
          <>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                setFieldError(null);
                await requestCode(email.trim());
                setPending(false);
              }}
            >
              Send a new code
            </Button>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setStep('email');
                setFieldError(null);
                setNotice(null);
              }}
            >
              Use a different email
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
