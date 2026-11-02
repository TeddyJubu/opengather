'use client';

/**
 * Signs this browser out through the auth library (cookie cleared, `Clear-Site-Data: "cache"`), then the caller does a
 * full page load: Next's in-memory router cache is reused on back/forward, so a client-side push would keep signed-in
 * pages there. Resolves false when the server could not be reached or refused, so the page can say so.
 */
export async function signOutHere(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/sign-out', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    return res.ok;
  } catch {
    return false;
  }
}
