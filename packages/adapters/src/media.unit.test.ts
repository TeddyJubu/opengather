// AT-AUTH-005 unit layer: private avatar storage keys, root and atomic writes.
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { assertPrivateStorage, createFileStorage } from './media.ts';

const root = mkdtempSync(join(tmpdir(), 'cool-events-storage-unit-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const storage = createFileStorage(root);
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('createFileStorage', () => {
  it('refuses a relative root', () => {
    expect(() => createFileStorage('data/media')).toThrow(/absolute/);
  });

  it('stores, reads and removes under server-generated keys only', async () => {
    await storage.put(`avatars/${ID}/original`, new Uint8Array([1, 2, 3]));
    expect(await storage.get(`avatars/${ID}/original`)).toEqual(new Uint8Array([1, 2, 3]));
    expect(readdirSync(join(root, 'avatars', ID))).toEqual(['original']);
    await storage.remove(`avatars/${ID}/original`);
    expect(await storage.get(`avatars/${ID}/original`)).toBeNull();
  });

  it('refuses any key that could leave the root or name another file', async () => {
    for (const key of [
      '../etc/passwd',
      `avatars/${ID}/../../../etc/passwd`,
      `/avatars/${ID}/original`,
      `avatars/${ID.toUpperCase()}/original`,
      `avatars/${ID}/original.svg`,
      `avatars/${ID}/original\n`,
      `media/${ID}/original`,
    ])
      await expect(storage.put(key, new Uint8Array([1])), key).rejects.toThrow(/Invalid storage key/);
  });

  it('leaves no temporary file behind when a write fails', async () => {
    const id = '1f8fad5b-d9cb-469f-a165-70867728950e';
    // The final path is a directory, so the rename into place fails after the temporary file was written.
    mkdirSync(join(root, 'avatars', id, 'original'), { recursive: true });
    await expect(storage.put(`avatars/${id}/original`, new Uint8Array([1]))).rejects.toThrow();
    expect(readdirSync(join(root, 'avatars', id))).toEqual(['original']);
  });
});

describe('assertPrivateStorage', () => {
  const served = ['/srv/app/public', '/srv/app/.next'];
  it('refuses a media root inside, or equal to, a web-served directory', () => {
    for (const root of ['/srv/app/public', '/srv/app/public/media', '/srv/app/public/../public/x', '/srv/app/.next/cache'])
      expect(() => assertPrivateStorage(root, served), root).toThrow(/web-served/);
  });
  it('accepts a root outside them, including a sibling whose name only starts the same', () => {
    for (const root of ['/var/lib/cool-events/media', '/srv/app/public-media', '/srv/app/data'])
      expect(() => assertPrivateStorage(root, served), root).not.toThrow();
  });
});
