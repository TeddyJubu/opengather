'use client';

import { useEffect, useId, useRef, type MouseEvent } from 'react';

export interface FieldError {
  fieldId: string;
  message: string;
}

/**
 * Submit-time error summary: takes focus when a submit's errors are shown, and each link moves focus to its field.
 * Pair it with the same message on each TextField so the error is announced both at the top and at the input.
 */
export function ErrorSummary({
  errors,
  title = 'There is a problem',
  focusKey,
}: {
  errors: FieldError[];
  title?: string;
  /** Change it on each submit (for example a submit count) to refocus even when the errors are unchanged. */
  focusKey?: string | number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const lastKey = useRef(focusKey);
  const mounted = useRef(false);
  const armed = useRef(false);
  // Keyed on content, not array identity, so a re-render with the same errors never steals focus from a field.
  const signature = errors.map((e) => `${e.fieldId}\u0000${e.message}`).join('\u0001');
  // Focus follows a submit, never the error content alone. A submit arms the summary; it takes focus when its errors
  // are actually shown. Those can be different renders: a caller may bump focusKey before the action resolves and set
  // the errors afterwards, or mount this summary only once errors exist. A quiet autosave revises the list under the
  // same focusKey without arming, so it cannot yank focus out of the field the person is typing in.
  useEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    const submitted = focusKey !== lastKey.current;
    lastKey.current = focusKey;
    if (submitted || (first && signature)) armed.current = true;
    if (!signature) {
      // A submit that resolved with no errors (a later render, same key) drops the arm, so a later quiet save stays quiet.
      if (!submitted && !first) armed.current = false;
      return;
    }
    if (armed.current) {
      armed.current = false;
      ref.current?.focus();
    }
  }, [focusKey, signature]);
  if (!errors.length) return null;

  const focusField = (e: MouseEvent<HTMLAnchorElement>, fieldId: string) => {
    const field = document.getElementById(fieldId);
    if (!field) return;
    e.preventDefault();
    field.focus();
    field.scrollIntoView({ block: 'center' });
  };

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-labelledby={titleId}
      className="rounded-md border-2 border-danger bg-surface p-4 focus-visible:outline-offset-4"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      <ul className="mt-2 list-disc ps-5">
        {errors.map((e) => (
          <li key={e.fieldId}>
            <a
              href={`#${e.fieldId}`}
              className="font-semibold text-danger hover:text-danger"
              onClick={(ev) => focusField(ev, e.fieldId)}
            >
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
