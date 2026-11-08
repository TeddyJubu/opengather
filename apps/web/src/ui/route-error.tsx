'use client';

import { Button } from './primitives';

/** The body of a route's error.tsx: the page's own heading, what is safe, and a retry. */
export function RouteError({ title, children, reset }: { title: string; children: string; reset: () => void }) {
  return (
    <>
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p role="alert" className="my-4 text-danger">
        {children}
      </p>
      <Button onClick={reset}>Try again</Button>
    </>
  );
}
