'use client';

import { useState, type FormEvent } from 'react';
import { ErrorSummary, type FieldError } from '@/ui/error-summary';
import { Button, TextField } from '@/ui/primitives';

// ponytail: a deliberately loose shape check for the specimen; real address validation belongs to the auth flow.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(data: FormData): FieldError[] {
  const name = String(data.get('name') ?? '').trim();
  const email = String(data.get('email') ?? '').trim();
  const errors: FieldError[] = [];
  if (!name) errors.push({ fieldId: 'demo-name', message: 'Enter your name.' });
  if (!email) errors.push({ fieldId: 'demo-email', message: 'Enter an email address.' });
  else if (!EMAIL.test(email))
    errors.push({ fieldId: 'demo-email', message: 'Enter an email address in the format name@example.com.' });
  return errors;
}

/** Specimen of the submit-time error pattern. Inputs are uncontrolled, so valid values survive a failed submit. */
export function FormPattern() {
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [checked, setChecked] = useState(false);
  const [submits, setSubmits] = useState(0);
  const errorFor = (id: string) => errors.find((e) => e.fieldId === id)?.message;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = validate(new FormData(e.currentTarget));
    setErrors(next);
    setChecked(next.length === 0);
    setSubmits((n) => n + 1);
  }

  return (
    <form
      aria-label="Example RSVP form"
      noValidate
      onSubmit={onSubmit}
      className="grid gap-4 rounded-md border border-border bg-surface p-4"
    >
      <ErrorSummary errors={errors} focusKey={submits} />
      <TextField id="demo-name" name="name" label="Name" autoComplete="name" error={errorFor('demo-name')} />
      <TextField
        id="demo-email"
        name="email"
        type="email"
        label="Email"
        hint="Hosts use it to send event updates."
        autoComplete="email"
        error={errorFor('demo-email')}
      />
      <div>
        <Button type="submit">Send RSVP</Button>
      </div>
      <p role="status" className="min-h-6 text-sm">
        {checked && 'Checked: nothing was sent. This example form has no server action.'}
      </p>
    </form>
  );
}
