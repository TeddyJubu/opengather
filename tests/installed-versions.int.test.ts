// AT-FND-002 (integration): the dependency tree pnpm actually installed matches the pinned manifests.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

interface Listed {
  name: string;
  path: string;
  dependencies?: Record<string, { version: string }>;
  devDependencies?: Record<string, { version: string }>;
}

it('installs exactly the versions each manifest pins', () => {
  const listed = JSON.parse(execFileSync('pnpm', ['list', '-r', '--depth', '0', '--json'], { encoding: 'utf8' })) as Listed[];
  expect(listed.length).toBeGreaterThanOrEqual(6);
  const drift: string[] = [];
  for (const project of listed) {
    const manifest = JSON.parse(readFileSync(join(project.path, 'package.json'), 'utf8'));
    for (const section of ['dependencies', 'devDependencies'] as const) {
      for (const [name, spec] of Object.entries<string>(manifest[section] ?? {})) {
        if (spec.startsWith('workspace:')) continue;
        const installed = project[section]?.[name]?.version;
        if (installed !== spec) drift.push(`${project.name} ${name}: pinned ${spec}, installed ${installed ?? 'missing'}`);
      }
    }
  }
  expect(drift).toEqual([]);
});
