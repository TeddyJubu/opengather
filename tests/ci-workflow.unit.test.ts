// AT-FND-005: the pull-request workflow runs every required check with least privilege and pinned actions.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const workflow = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

describe('CI workflow', () => {
  it('runs on pull requests and pushes to main', () => {
    expect(workflow).toMatch(/^on:\n {2}pull_request:\n {2}push:\n {4}branches: \[main\]/m);
  });

  it('grants the token read-only repository access and never persists credentials', () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(workflow).not.toMatch(/:\s*write\b/);
    const checkouts = workflow.match(/uses: actions\/checkout@/g) ?? [];
    expect(checkouts.length).toBeGreaterThan(0);
    expect(workflow.match(/persist-credentials: false/g)).toHaveLength(checkouts.length);
  });

  it('pins every action to a full commit SHA', () => {
    const uses = [...workflow.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThan(0);
    for (const ref of uses) expect(ref).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
  });

  it('installs the pinned toolchain from the lockfile', () => {
    expect(workflow).toContain('node-version-file: .node-version');
    expect(workflow).toContain(`npm install --global ${pkg.packageManager}`);
    expect(workflow).toContain('pnpm install --frozen-lockfile');
  });

  it('runs the full quality suite and reviews dependency changes on pull requests', () => {
    expect(workflow).toContain('run: pnpm quality:check');
    expect(workflow).toMatch(/dependency-review:\n(?:.*\n)*? {4}if: github\.event_name == 'pull_request'/);
    expect(workflow).toContain('ref: ${{ github.event.pull_request.base.sha }}');
    expect(workflow).toContain('run: node scripts/osv-diff.mjs .base/pnpm-lock.yaml pnpm-lock.yaml');
  });

  it('runs the dependency scanner from an image pinned by tag and digest', () => {
    const script = readFileSync(join(root, 'scripts/osv-diff.mjs'), 'utf8');
    expect(script).toMatch(/'ghcr\.io\/google\/osv-scanner:v[\d.]+@sha256:[0-9a-f]{64}'/);
  });

  it('quality:check covers formatting, traceability, lint, types, tests, build, browser suites and audit', () => {
    const steps = (pkg.scripts['quality:check'] as string).split(' && ');
    expect(steps).toEqual([
      'pnpm format:check',
      'pnpm spec:check',
      'pnpm lint',
      'pnpm typecheck',
      'pnpm test:unit',
      'pnpm test:integration',
      'pnpm build',
      'pnpm test:e2e',
      'pnpm test:a11y',
      'pnpm audit:deps',
    ]);
  });
});
