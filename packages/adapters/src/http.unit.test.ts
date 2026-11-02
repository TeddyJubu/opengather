// AT-AUTH-005 unit layer: the avatar upload route's origin check and capped body reader.
import { describe, expect, it } from 'vitest';
import { readCappedBody, sameOrigin } from './http.ts';

const PUBLIC = 'https://events.example.org';
const post = (headers: Record<string, string>, body?: Uint8Array | ReadableStream<Uint8Array> | null) =>
  new Request(`${PUBLIC}/api/v1/me/avatar`, { method: 'POST', headers, body, duplex: 'half' } as RequestInit);
/**
 * A body streamed in chunks with no Content-Length, as a client that hides its size would send it. `pulled` counts
 * the chunks the reader asked for and `cancelled` records that it stopped the stream, so a test can prove the reader
 * never consumes more than it needs.
 */
function streamed(chunks: number, size: number) {
  const probe = { pulled: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(c) {
        if (probe.pulled === chunks) return c.close();
        probe.pulled++;
        c.enqueue(new Uint8Array(size));
      },
      cancel() {
        probe.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, probe };
}

describe('sameOrigin', () => {
  it('accepts only the exact public origin, and refuses a missing Origin', () => {
    expect(sameOrigin(post({ origin: PUBLIC }), PUBLIC)).toBe(true);
    for (const origin of ['https://evil.example', 'http://events.example.org', 'https://events.example.org:8443', 'null'])
      expect(sameOrigin(post({ origin }), PUBLIC), origin).toBe(false);
    expect(sameOrigin(post({}), PUBLIC)).toBe(false);
  });
});

describe('readCappedBody', () => {
  it('returns the whole body when it fits, with or without a declared length', async () => {
    expect(await readCappedBody(post({}, new Uint8Array([1, 2, 3])), 3)).toEqual(new Uint8Array([1, 2, 3]));
    expect(await readCappedBody(post({}, streamed(4, 10).stream), 40)).toHaveLength(40);
    expect(await readCappedBody(post({ 'content-length': '40' }, streamed(4, 10).stream), 40)).toHaveLength(40);
  });

  it('refuses a declared size over the limit without reading a single chunk', async () => {
    const { stream, probe } = streamed(5, 10);
    expect(await readCappedBody(post({ 'content-length': '41' }, stream), 40)).toBe('too_large');
    expect(probe.pulled).toBe(0);
  });

  it('stops reading and cancels the stream at the first chunk past the limit, whatever was declared', async () => {
    const hidden = streamed(100, 10);
    expect(await readCappedBody(post({}, hidden.stream), 40)).toBe('too_large');
    expect(hidden.probe.pulled).toBe(5);
    expect(hidden.probe.cancelled).toBe(true);
    // A declared length that undercounts the body is refused as soon as the body outgrows it.
    const lying = streamed(100, 10);
    expect(await readCappedBody(post({ 'content-length': '15' }, lying.stream), 40)).toBe('too_large');
    expect(lying.probe.pulled).toBe(2);
    expect(lying.probe.cancelled).toBe(true);
  });
});
