'use client';

import { useEffect, useId, useRef, type MouseEvent } from 'react';

export interface FieldError {
  fieldId: string;
  message: string;
}

/**
 * Submit-time error summary: takes focus whenever a new list of errors arrives, and each link moves focus to its field.
 * Pair it with the same message on each TextField so the error is announced both at the top and at the input.
 */
export function ErrorSummary({ errors, title = 'There is a problem' }: { errors: FieldError[]; title?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (errors.length) ref.current?.focus();
  }, [errors]);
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
