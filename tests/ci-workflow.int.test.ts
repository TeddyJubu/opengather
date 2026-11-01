// AT-FND-005 (integration): the real actionlint binary accepts the workflow and rejects a known-bad one.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const ACTIONLINT = 'rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667';
const actionlint = (args: string[], input?: string) =>
  // --quiet: a first pull on a fresh runner writes progress to stderr, which is not actionlint output.
  spawnSync(
    'docker',
    ['run', '--rm', '--quiet', '-i', '-v', `${root}:/repo:ro`, '-w', '/repo', ACTIONLINT, '-no-color', ...args],
    {
      input,
      encoding: 'utf8',
    },
  );

it('passes actionlint, including its script-injection and expression checks', () => {
  const result = actionlint([]);
  expect(result.stdout + result.stderr).toBe('');
  expect(result.status).toBe(0);
});

it('would reject an untrusted expression in a run step (negative control)', () => {
  const bad =
    'on: [pull_request]\njobs:\n  x:\n    runs-on: ubuntu-24.04\n    steps:\n      - run: echo "${{ github.event.pull_request.title }}"\n';
  const result = actionlint(['-'], bad);
  expect(result.status).toBe(1);
  expect(result.stdout).toContain('potentially untrusted');
});
