// AT-FND-005 (integration): the real OSV-Scanner dependency review fails only on vulnerabilities a change adds,
// and fails closed when it cannot scan. The fixture pins lodash 4.17.15, which has permanent published advisories.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const fixture = join(root, 'tests/fixtures/osv/package-lock.json');
const review = (base: string, head: string) =>
  spawnSync('node', [join(root, 'scripts/osv-diff.mjs'), base, head], { encoding: 'utf8' });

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

it('fails closed when the head lockfile cannot be scanned', () => {
  const result = review(fixture, join(root, 'tests/fixtures/osv/missing-head.json'));
  expect(result.status).toBe(2);
});
