import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

// Accessible primitives (FND-009), shadcn-style: plain components over semantic Tailwind tokens, Radix Slot for asChild.

const BUTTON = {
  base: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-sm px-5 font-semibold no-underline transition-[color,background-color,border-color] disabled:cursor-not-allowed disabled:opacity-60',
  primary: 'bg-primary text-on-primary hover:bg-primary-hover hover:text-on-primary',
  secondary: 'border border-border-strong bg-surface text-text hover:bg-surface-sunken hover:text-text',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  /** Render the single child (for example a link) with button styling instead of a <button>. */
  asChild?: boolean;
}

export function Button({ variant = 'primary', asChild, className, type, ...props }: ButtonProps) {
  const classes = `${BUTTON.base} ${BUTTON[variant]} ${className ?? ''}`;
  if (asChild) return <Slot className={classes} {...props} />;
  return <button type={type ?? 'button'} className={classes} {...props} />;
}

/** The box shared by text inputs, selects and textareas. */
export const INPUT =
  'min-h-11 w-full rounded-sm border border-border-strong bg-surface px-3 text-text aria-invalid:border-2 aria-invalid:border-danger';

export function Hint({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="text-sm text-text-muted">
      {children}
    </p>
  );
}

/** A field's error under its label; the field's aria-describedby points at `id`. Renders nothing without a message. */
export function ErrorText({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-semibold text-danger">
      <span className="sr-only">Error: </span>
      {message}
    </p>
  );
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  /** Shown under the label and announced with the input; also sets aria-invalid. */
  error?: string;
}

export function TextField({
  id,
  label,
  hint,
  error,
  className,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  ...input
}: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={`grid gap-1.5 ${className ?? ''}`}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && <Hint id={hintId}>{hint}</Hint>}
      <ErrorText id={errorId} message={error} />
      {/* Props first, so `error` stays authoritative for aria-invalid and a caller's description is merged, not lost. */}
      <input
        {...input}
        id={id}
        aria-invalid={error ? true : invalid}
        aria-describedby={[describedBy, hintId, errorId].filter(Boolean).join(' ') || undefined}
        className={INPUT}
      />
    </div>
  );
}

/** Placeholder block for loading states. Put aria-busy and a text status on the region that is loading. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-sm bg-surface-sunken ${className ?? ''}`} />;
}
