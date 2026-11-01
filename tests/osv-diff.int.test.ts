// AT-FND-005 (integration): the real OSV-Scanner dependency review fails only on vulnerabilities a change adds,
// and fails closed when it cannot scan. The fixtures are pnpm lockfiles, the format CI scans; they pin lodash 4.17.15
// (and, in second-copy, also 4.17.11), which have permanent published advisories.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const fixture = join(root, 'tests/fixtures/osv/pnpm-lock.yaml');
const review = (base: string, head: string, env: NodeJS.ProcessEnv = process.env) =>
  spawnSync('node', [join(root, 'scripts/osv-diff.mjs'), base, head], { encoding: 'utf8', env });

it('passes when the vulnerabilities were already on the base branch', () => {
  const result = review(fixture, fixture);
  expect(result.stderr).toBe('');
  expect(result.stdout).toContain('no new vulnerabilities');
  expect(result.status).toBe(0);
});

it('fails and names the advisory when the change adds a vulnerable package', () => {
  const result = review(join(root, 'tests/fixtures/osv/missing-base.json'), fixture);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('lodash@4.17.15 GHSA-35jh-r3h4-6jhm');
});

it('fails when the change adds a second vulnerable copy of a package the base already has', () => {
  const result = review(fixture, join(root, 'tests/fixtures/osv/second-copy/pnpm-lock.yaml'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('lodash@4.17.11 GHSA-35jh-r3h4-6jhm');
  expect(result.stderr).not.toContain('lodash@4.17.15');
});

it('fails closed when the head lockfile cannot be scanned', () => {
  const result = review(fixture, join(root, 'tests/fixtures/osv/missing-head.json'));
  expect(result.status).toBe(2);
});

it('fails closed, not as a finding, when the scanner output is unreadable', () => {
  const bin = mkdtempSync(join(tmpdir(), 'osv-stub-'));
  writeFileSync(join(bin, 'docker'), '#!/bin/sh\necho "not json"\n');
  chmodSync(join(bin, 'docker'), 0o755);
  const result = review(fixture, fixture, { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` });
  expect(result.status).toBe(2);
  expect(result.stderr).toContain('is not JSON');
});
