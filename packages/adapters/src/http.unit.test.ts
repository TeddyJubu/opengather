// AT-AUTH-005 unit layer: the avatar upload route's origin check and capped body reader.
import { describe, expect, it } from 'vitest';
import { readCappedBody, sameOrigin } from './http.ts';

const PUBLIC = 'https://events.example.org';
const post = (headers: Record<string, string>, body?: Uint8Array | ReadableStream<Uint8Array> | null) =>
  new Request(`${PUBLIC}/api/v1/me/avatar`, { method: 'POST', headers, body, duplex: 'half' } as RequestInit);
/** A body streamed in chunks with no Content-Length, as a client that hides its size would send it. */
const streamed = (chunks: number, size: number) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < chunks; i++) c.enqueue(new Uint8Array(size));
      c.close();
    },
  });

describe('sameOrigin', () => {
  it('accepts only the exact public origin, and refuses a missing Origin', () => {
    expect(sameOrigin(post({ origin: PUBLIC }), PUBLIC)).toBe(true);
    for (const origin of ['https://evil.example', 'http://events.example.org', 'https://events.example.org:8443', 'null'])
      expect(sameOrigin(post({ origin }), PUBLIC), origin).toBe(false);
    expect(sameOrigin(post({}), PUBLIC)).toBe(false);
  });
});

describe('readCappedBody', () => {
  it('returns the whole body when it fits', async () => {
    expect(await readCappedBody(post({}, new Uint8Array([1, 2, 3])), 3)).toEqual(new Uint8Array([1, 2, 3]));
    expect(await readCappedBody(post({}, streamed(4, 10)), 40)).toHaveLength(40);
  });
  it('refuses a declared size over the limit without reading', async () => {
    expect(await readCappedBody(post({ 'content-length': '41' }, streamed(1, 1)), 40)).toBe('too_large');
  });
  it('refuses a streamed body that passes the limit, whatever it declared', async () => {
    expect(await readCappedBody(post({}, streamed(5, 10)), 40)).toBe('too_large');
    expect(await readCappedBody(post({ 'content-length': '1' }, streamed(5, 10)), 40)).toBe('too_large');
  });
});
