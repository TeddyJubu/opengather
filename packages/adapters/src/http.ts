// Request guards for route handlers that change state outside Better Auth and server actions (the avatar upload).

/**
 * CSRF guard: the request's Origin must be this deployment's public origin. Stricter than Next's server-action check,
 * which lets a request with no Origin header through: here a missing Origin is refused too.
 */
export const sameOrigin = (req: Request, publicUrl: string): boolean => req.headers.get('origin') === new URL(publicUrl).origin;

/**
 * Reads a request body, refusing it as soon as it passes `max` bytes. A declared Content-Length over the limit is
 * refused before reading; a missing or false one cannot help, because the bytes are counted as they arrive. With a
 * declared length the body is written straight into one buffer of that size (no second full-size copy), and more
 * bytes than declared are refused.
 */
export async function readCappedBody(req: Request, max: number): Promise<Uint8Array | 'too_large'> {
  const header = req.headers.get('content-length');
  const declared = header === null ? NaN : Number(header);
  if (Number.isFinite(declared) && declared > max) return 'too_large';
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const preallocated = Number.isInteger(declared) && declared >= 0 ? new Uint8Array(declared) : null;
  const limit = preallocated ? declared : max;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.byteLength > limit) {
      await reader.cancel();
      return 'too_large';
    }
    if (preallocated) preallocated.set(value, total);
    else chunks.push(value);
    total += value.byteLength;
  }
  if (preallocated) return total === declared ? preallocated : preallocated.subarray(0, total);
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}
