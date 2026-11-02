// AT-AUTH-005 integration and authorization: the avatar pipeline on real PostgreSQL, real files and real libvips (sharp).
// Uploads are checked by byte signature and size, quarantined, re-encoded by the worker with every metadata block
// stripped, served only to their owner, and refused (keeping the previous photo) when malicious or oversized.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { sql } from '@opengather/db';
import {
  AVATAR_LIMITS,
  ForbiddenError,
  WORKER,
  loadProfile,
  processAvatar,
  readAvatar,
  removeAvatar,
  resolveSession,
  saveProfile,
  uploadAvatar,
  type Actor,
} from '@opengather/domain';
import { client, seedEvent, testRuntime, uniqueEmail } from './auth-client.ts';

const root = mkdtempSync(join(tmpdir(), 'opengather-avatar-test-'));
const rt = testRuntime({ STORAGE_ROOT: root });
const c = client(rt);
afterAll(async () => {
  await rt.close();
  rmSync(root, { recursive: true, force: true });
});

const actorFor = async (cookie: string) =>
  (await resolveSession(rt.deps, await rt.auth.api.getSession({ headers: new Headers({ cookie }) }))).actor;
async function withProfile(email = uniqueEmail('avatar')): Promise<Actor> {
  const actor = await actorFor((await c.verify(email, { createAccount: true })).cookie!);
  await saveProfile(rt.deps, actor, {
    displayName: 'Avatar tester',
    bio: '',
    birthdayMonth: '',
    birthdayDay: '',
    birthdayVisible: false,
    socialLinks: [],
  });
  return actor;
}
const userId = (a: Actor) => (a.kind === 'account' ? a.userId : '');
const files = (id: string) => {
  try {
    return readdirSync(join(root, 'avatars', id)).sort();
  } catch {
    return [];
  }
};
const assetCount = async (a: Actor) =>
  Number((await rt.deps.db.execute(sql`select count(*) as n from media_assets where owner_user_id = ${userId(a)}`)).rows[0]!.n);
/** The PostgreSQL constraint that refused a query (Drizzle wraps the driver error in `cause`). */
const refusedBy = (query: Promise<unknown>) =>
  query.then(
    () => null,
    (err: { cause?: { constraint?: string } }) => err.cause?.constraint ?? 'unknown',
  );

// A camera-style JPEG: GPS coordinates, a device make and a private marker in its EXIF.
const jpegWithGps = () =>
  sharp({ create: { width: 800, height: 600, channels: 3, background: '#c33' } })
    .withExif({
      IFD0: { Make: 'PRIVATE-MARKER-Phone', Copyright: 'PRIVATE-MARKER' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 48/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '90/1 24/1 0/1' },
    })
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>PRIVATE-MARKER-XMP</dc:creator></rdf:Description></rdf:RDF></x:xmpmeta>',
    )
    .withIccProfile('p3')
    .jpeg()
    .toBuffer();
const smallPng = (colour = '#36c') =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: colour } })
    .png()
    .toBuffer();

/** A tiny, valid-looking PNG whose header claims width x height: a decompression bomb if anyone believed it. */
function pngClaiming(width: number, height: number): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB, no interlace
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(Buffer.alloc(64))),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

async function uploadAndProcess(actor: Actor, bytes: Uint8Array) {
  const up = await uploadAvatar(rt.deps, actor, bytes);
  if (up.status !== 'processing') throw new Error(`upload refused: ${up.status}`);
  return { id: up.assetId, outcome: await processAvatar(rt.deps, WORKER, up.assetId) };
}

describe('avatar pipeline', () => {
  it('re-encodes a camera photo to a 256 px WebP with no EXIF, GPS or other metadata, and deletes the original', async () => {
    const input = await jpegWithGps();
    // The fixture really carries GPS and the marker, so their absence afterwards means something.
    const before = await sharp(input).metadata();
    expect(before.exif?.length).toBeGreaterThan(0);
    expect(before.xmp?.length).toBeGreaterThan(0);
    expect(before.icc?.length).toBeGreaterThan(0);
    expect(input.includes('PRIVATE-MARKER')).toBe(true);

    const actor = await withProfile();
    const up = await uploadAvatar(rt.deps, actor, new Uint8Array(input));
    expect(up.status).toBe('processing');
    const id = up.status === 'processing' ? up.assetId : '';
    // Quarantined: stored, not decoded, not served, not yet the avatar.
    expect(files(id)).toEqual(['original']);
    expect(await readAvatar(rt.deps, actor, id)).toBeNull();
    expect((await loadProfile(rt.deps, actor)).avatar).toMatchObject({ current: null, pending: true, failed: null });

    expect(await processAvatar(rt.deps, WORKER, id)).toBe('ready');
    expect(files(id)).toEqual(['avatar.webp']);
    const out = await readAvatar(rt.deps, actor, id);
    expect(out).not.toBeNull();
    const meta = await sharp(out!).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: AVATAR_LIMITS.size, height: AVATAR_LIMITS.size });
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.iptc).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(Buffer.from(out!).includes('PRIVATE-MARKER')).toBe(false);

    const profile = await loadProfile(rt.deps, actor);
    expect(profile.avatar).toEqual({ current: id, pending: false, failed: null });
    expect(profile.preview?.avatar).toBe(id);
  });

  it('is idempotent: a retried job changes nothing, and only the worker may run it', async () => {
    const actor = await withProfile();
    const { id } = await uploadAndProcess(actor, new Uint8Array(await smallPng()));
    expect(await processAvatar(rt.deps, WORKER, id)).toBe('skipped');
    expect(files(id)).toEqual(['avatar.webp']);
    await expect(processAvatar(rt.deps, actor, id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('a newer upload wins even when an older one finishes processing last', async () => {
    const actor = await withProfile();
    const older = await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng('#111')));
    const now = rt.deps.now;
    rt.deps.now = () => new Date(now().getTime() + 1000);
    try {
      const newer = await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng('#eee')));
      if (older.status !== 'processing' || newer.status !== 'processing') throw new Error('refused');
      await processAvatar(rt.deps, WORKER, newer.assetId);
      await processAvatar(rt.deps, WORKER, older.assetId);
      expect((await loadProfile(rt.deps, actor)).avatar?.current).toBe(newer.assetId);
      // The late older photo was superseded at once: its row is deleted and its file is gone.
      expect(files(older.assetId)).toEqual([]);
      expect(await readAvatar(rt.deps, actor, older.assetId)).toBeNull();
    } finally {
      rt.deps.now = now;
    }
  });

  it('replacing a photo deletes the previous one, and removing it leaves no file behind', async () => {
    const actor = await withProfile();
    const first = await uploadAndProcess(actor, new Uint8Array(await smallPng('#123')));
    const second = await uploadAndProcess(actor, new Uint8Array(await smallPng('#456')));
    expect(files(first.id)).toEqual([]);
    expect((await loadProfile(rt.deps, actor)).avatar?.current).toBe(second.id);
    expect(await removeAvatar(rt.deps, actor)).toEqual({ removed: true });
    expect(files(second.id)).toEqual([]);
    expect(await readAvatar(rt.deps, actor, second.id)).toBeNull();
    expect((await loadProfile(rt.deps, actor)).avatar?.current).toBeNull();
    expect(await removeAvatar(rt.deps, actor)).toEqual({ removed: false });
  });

  it('a profile save never touches the avatar', async () => {
    const actor = await withProfile();
    const { id } = await uploadAndProcess(actor, new Uint8Array(await smallPng()));
    await saveProfile(rt.deps, actor, {
      displayName: 'Renamed',
      bio: '',
      birthdayMonth: '',
      birthdayDay: '',
      birthdayVisible: false,
      socialLinks: [],
    });
    expect((await loadProfile(rt.deps, actor)).avatar?.current).toBe(id);
  });
});

describe('avatar failure paths', () => {
  it('removing the photo also cancels an upload still being processed, so the removed photo cannot come back', async () => {
    const actor = await withProfile();
    await uploadAndProcess(actor, new Uint8Array(await smallPng('#111')));
    const pending = await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng('#999')));
    if (pending.status !== 'processing') throw new Error('refused');
    await removeAvatar(rt.deps, actor);
    expect(files(pending.assetId)).toEqual([]);
    expect(await processAvatar(rt.deps, WORKER, pending.assetId)).toBe('skipped');
    expect(files(pending.assetId)).toEqual([]);
    expect((await loadProfile(rt.deps, actor)).avatar).toMatchObject({ current: null, pending: false });
  });

  it('a missing original fails the job loudly (so it retries) instead of reading as a bad photo', async () => {
    const actor = await withProfile();
    const up = await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng()));
    if (up.status !== 'processing') throw new Error('refused');
    rmSync(join(root, 'avatars', up.assetId), { recursive: true, force: true });
    await expect(processAvatar(rt.deps, WORKER, up.assetId)).rejects.toThrow(/original/);
    const [row] = (await rt.deps.db.execute(sql`select state from media_assets where id = ${up.assetId}`)).rows;
    expect(row).toEqual({ state: 'quarantined' });
  });

  it('a photo whose processing never finished is reported as failed after ten minutes, not as processing forever', async () => {
    const actor = await withProfile();
    const up = await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng()));
    if (up.status !== 'processing') throw new Error('refused');
    expect((await loadProfile(rt.deps, actor)).avatar).toMatchObject({ pending: true, failed: null });
    const now = rt.deps.now;
    rt.deps.now = () => new Date(now().getTime() + AVATAR_LIMITS.staleAfterMs + 1000);
    try {
      expect((await loadProfile(rt.deps, actor)).avatar).toMatchObject({ pending: false, failed: 'stalled' });
    } finally {
      rt.deps.now = now;
    }
  });

  it('rejects a truncated photo instead of saving a half-grey one', async () => {
    const actor = await withProfile();
    const whole = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#c33' } })
      .jpeg()
      .toBuffer();
    const { outcome } = await uploadAndProcess(actor, new Uint8Array(whole.subarray(0, Math.floor(whole.length / 2))));
    expect(outcome).toBe('rejected');
  });

  it('a retried job for a finished photo still deletes an original a crash left behind', async () => {
    const actor = await withProfile();
    const png = new Uint8Array(await smallPng());
    const { id } = await uploadAndProcess(actor, png);
    // A crash after the processing transaction committed, before the original was deleted:
    await rt.deps.storage.put(`avatars/${id}/original`, png);
    expect(files(id)).toEqual(['avatar.webp', 'original']);
    expect(await processAvatar(rt.deps, WORKER, id)).toBe('skipped');
    expect(files(id)).toEqual(['avatar.webp']);
    expect(await readAvatar(rt.deps, actor, id)).not.toBeNull();
  });

  it('two uploads created in the same millisecond resolve to the one reported as newest (higher id)', async () => {
    const actor = await withProfile();
    const now = rt.deps.now;
    const fixed = now();
    rt.deps.now = () => fixed;
    try {
      const a = await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng('#123')));
      const b = await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng('#456')));
      if (a.status !== 'processing' || b.status !== 'processing') throw new Error('refused');
      const [winner, loser] = a.assetId > b.assetId ? [a.assetId, b.assetId] : [b.assetId, a.assetId];
      // The winner finishes first; the loser finishing last must not replace it.
      await processAvatar(rt.deps, WORKER, winner);
      await processAvatar(rt.deps, WORKER, loser);
      expect((await loadProfile(rt.deps, actor)).avatar?.current).toBe(winner);
    } finally {
      rt.deps.now = now;
    }
  });

  it('a malformed or unknown image id is simply not found', async () => {
    const actor = await withProfile();
    for (const id of ['-'.repeat(36), 'not-a-uuid', '../../etc/passwd', '00000000-0000-4000-8000-000000000000'])
      expect(await readAvatar(rt.deps, actor, id)).toBeNull();
  });
});

describe('malicious and oversized uploads', () => {
  it('refuses SVG, HTML, GIF and empty bodies by their bytes, storing nothing', async () => {
    const actor = await withProfile();
    for (const body of [
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(document.cookie)</script></svg>',
      '<!doctype html><script>fetch("/api/auth/get-session")</script>',
      'GIF89a\u0001\u0000\u0001\u0000',
      '',
    ])
      expect((await uploadAvatar(rt.deps, actor, new TextEncoder().encode(body))).status).toBe('unsupported');
    expect(await assetCount(actor)).toBe(0);
  });

  it('refuses a body over 15 MB before storing or reading it as an image', async () => {
    const actor = await withProfile();
    const big = new Uint8Array(AVATAR_LIMITS.maxBytes + 1);
    big.set([0xff, 0xd8, 0xff]); // a JPEG signature, so only the size can be the reason
    expect((await uploadAvatar(rt.deps, actor, big)).status).toBe('too_large');
    expect(await assetCount(actor)).toBe(0);
  });

  it('rejects a PNG-signed polyglot of garbage in the worker and keeps the previous photo', async () => {
    const actor = await withProfile();
    const good = await uploadAndProcess(actor, new Uint8Array(await smallPng()));
    const polyglot = new Uint8Array([
      ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      ...new TextEncoder().encode('<script>alert(1)</script>'.repeat(20)),
    ]);
    const bad = await uploadAndProcess(actor, polyglot);
    expect(bad.outcome).toBe('rejected');
    expect(files(bad.id)).toEqual([]);
    const profile = await loadProfile(rt.deps, actor);
    expect(profile.avatar).toEqual({ current: good.id, pending: false, failed: 'undecodable' });
    expect(await readAvatar(rt.deps, actor, bad.id)).toBeNull();
  });

  it('rejects a decompression bomb from its header, without decoding it', async () => {
    const actor = await withProfile();
    const bomb = pngClaiming(50_000, 50_000); // 2.5 gigapixels claimed in a few hundred bytes
    expect(bomb.byteLength).toBeLessThan(1000);
    const started = Date.now();
    const { id, outcome } = await uploadAndProcess(actor, bomb);
    expect(outcome).toBe('rejected');
    expect(Date.now() - started).toBeLessThan(5_000);
    expect((await loadProfile(rt.deps, actor)).avatar?.failed).toBe('too_many_pixels');
    expect(files(id)).toEqual([]);
  });

  it('stops a person at the hourly upload budget, atomically under concurrency', async () => {
    const actor = await withProfile();
    const png = new Uint8Array(await smallPng());
    const results = await Promise.all(
      Array.from({ length: AVATAR_LIMITS.uploadsPerHour + 3 }, () => uploadAvatar(rt.deps, actor, png)),
    );
    expect(results.filter((r) => r.status === 'processing')).toHaveLength(AVATAR_LIMITS.uploadsPerHour);
    expect(results.filter((r) => r.status === 'rate_limited')).toHaveLength(3);
    expect(await assetCount(actor)).toBe(AVATAR_LIMITS.uploadsPerHour);
    // A refused upload leaves no quarantined file behind.
    const stored = readdirSync(join(root, 'avatars')).filter((d) =>
      results.some((r) => r.status === 'processing' && r.assetId === d),
    );
    expect(stored).toHaveLength(AVATAR_LIMITS.uploadsPerHour);
  });

  it('asks for a saved profile before a photo', async () => {
    const actor = await actorFor((await c.verify(uniqueEmail('avatar-noprofile'), { createAccount: true })).cookie!);
    expect((await uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng()))).status).toBe('no_profile');
    expect(await assetCount(actor)).toBe(0);
  });
});

describe('who may upload and see an avatar', () => {
  it("another person, a guest and an anonymous caller cannot see or replace someone's avatar", async () => {
    const owner = await withProfile();
    const { id } = await uploadAndProcess(owner, new Uint8Array(await smallPng()));
    const stranger = await withProfile();
    const email = uniqueEmail('avatar-guest');
    const event = await seedEvent(rt, { invite: [email] });
    const guest = await actorFor((await c.verify(email, { guestEvent: event.slug })).cookie!);
    expect(guest.kind).toBe('guest');
    const anonymous: Actor = { kind: 'anonymous' };

    for (const actor of [stranger, guest, anonymous]) expect(await readAvatar(rt.deps, actor, id)).toBeNull();
    for (const actor of [guest, anonymous]) {
      await expect(uploadAvatar(rt.deps, actor, new Uint8Array(await smallPng()))).rejects.toBeInstanceOf(ForbiddenError);
      await expect(removeAvatar(rt.deps, actor)).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(await readAvatar(rt.deps, owner, id)).not.toBeNull();
  });

  it("the database refuses pointing a profile at someone else's photo, or a ready photo without dimensions", async () => {
    const owner = await withProfile();
    const { id } = await uploadAndProcess(owner, new Uint8Array(await smallPng()));
    const mallory = await withProfile();
    expect(
      await refusedBy(rt.deps.db.execute(sql`update profiles set avatar_asset_id = ${id} where user_id = ${userId(mallory)}`)),
    ).toBe('profiles_avatar_owned');
    expect(
      await refusedBy(
        rt.deps.db.execute(
          sql`insert into media_assets (id, owner_user_id, purpose, state, byte_size, created_at, updated_at)
              values (gen_random_uuid(), ${userId(owner)}, 'avatar', 'ready', 10, now(), now())`,
        ),
      ),
    ).toBe('media_assets_ready_dimensions');
  });

  // Rows only: removing a deleted person's files belongs to account deletion (AUTH-008), which does not exist yet.
  it("deleting a person's identity row removes their profile and photo rows (the composite key does not block it)", async () => {
    const actor = await withProfile();
    await uploadAndProcess(actor, new Uint8Array(await smallPng()));
    await rt.deps.db.execute(sql`delete from auth_users where id = ${userId(actor)}`);
    expect(await assetCount(actor)).toBe(0);
    const [row] = (await rt.deps.db.execute(sql`select count(*)::int as n from profiles where user_id = ${userId(actor)}`)).rows;
    expect(row).toEqual({ n: 0 });
  });
});
