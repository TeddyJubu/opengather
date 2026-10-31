// AT-FND-002: exact pinned versions, a committed lockfile, digest-pinned images, and a version record that matches reality.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const manifests = [
  'package.json',
  ...['apps', 'packages'].flatMap((d) => readdirSync(join(root, d)).map((p) => `${d}/${p}/package.json`)),
]
  .filter((p) => existsSync(join(root, p)))
  .map((p) => ({ path: p, json: JSON.parse(read(p)) as Record<string, Record<string, string> | string> }));
const external = manifests.flatMap(({ path, json }) =>
  (['dependencies', 'devDependencies'] as const).flatMap((section) =>
    Object.entries((json[section] as Record<string, string> | undefined) ?? {})
      .filter(([, spec]) => !spec.startsWith('workspace:'))
      .map(([name, spec]) => ({ path, name, spec })),
  ),
);

describe('dependency pinning', () => {
  it('pins every external dependency to an exact stable version', () => {
    expect(external.length).toBeGreaterThan(0);
    const floating = external.filter(({ spec }) => !/^\d+\.\d+\.\d+$/.test(spec));
    expect(floating).toEqual([]);
  });

  it('pins the package manager and Node runtime exactly', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+$/);
    expect(pkg.devEngines.runtime.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(read('.node-version').trim()).toBe(pkg.devEngines.runtime.version);
  });

  it('commits a lockfile and refuses versions younger than seven days', () => {
    expect(read('pnpm-lock.yaml')).toMatch(/^lockfileVersion:/);
    expect(read('pnpm-workspace.yaml')).toMatch(/^minimumReleaseAge: 10080$/m);
  });

  it('pins container images by digest', () => {
    const images = [...read('infra/compose.yaml').matchAll(/^\s*image:\s*(\S+)/gm)].map((m) => m[1]);
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image).toMatch(/:[\w.-]+@sha256:[a-f0-9]{64}$/);
  });

  it('records every direct dependency at its exact version in docs/VERSIONS.md', () => {
    const doc = read('docs/VERSIONS.md');
    const missing = external.filter(({ name, spec }) => !doc.includes(`| \`${name}\` | ${spec} |`));
    expect(missing).toEqual([]);
  });
});
