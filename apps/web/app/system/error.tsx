'use client';

export default function SystemError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main>
      <h1>System status</h1>
      <p role="alert">The status check failed unexpectedly. Details are in the server log.</p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
