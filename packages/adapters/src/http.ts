// Request guards for route handlers that change state outside Better Auth and server actions (the avatar upload).

/**
 * CSRF guard: the request's Origin must be this deployment's public origin. Stricter than Next's server-action check,
 * which lets a request with no Origin header through: here a missing Origin is refused too.
 */
export const sameOrigin = (req: Request, publicUrl: string): boolean => req.headers.get('origin') === new URL(publicUrl).origin;

/**
 * Reads a request body, refusing it as soon as it passes `max` bytes. A declared Content-Length over the limit is
 * refused before reading; a missing or false one cannot help, because the bytes are counted as they arrive.
 */
export async function readCappedBody(req: Request, max: number): Promise<Uint8Array | 'too_large'> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) return 'too_large';
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return 'too_large';
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}
