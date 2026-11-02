// AT-FND-007: every feature maps to a task and tests, and "done" requires executed evidence rather than a narrative claim.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const SKIP = new Set(['node_modules', '.next', 'artifacts', '.git', 'test-results', 'playwright-report']);

interface Tracker {
  backlog: { tasks: Record<string, unknown>[] };
  contracts: { feature_contracts: Record<string, unknown>[] };
}

let copy: string;
beforeAll(() => {
  copy = mkdtempSync(join(tmpdir(), 'og-tracker-'));
  cpSync(root, copy, {
    recursive: true,
    filter: (src) =>
      !relative(root, src)
        .split('/')
        .some((part) => SKIP.has(part)),
  });
});
afterAll(() => rmSync(copy, { recursive: true, force: true }));

const validate = (dir: string) => {
  const r = spawnSync('python3', [join(dir, 'scripts/validate_spec.py')], { encoding: 'utf8' });
  return { status: r.status, errors: (JSON.parse(r.stdout) as { errors: string[] }).errors };
};

/** Applies a corruption to a fresh copy of the tracker files, validates, then restores them. */
function validateCorrupted(corrupt: (t: Tracker) => void) {
  const files = { backlog: join(copy, 'tasks/backlog.json'), contracts: join(copy, 'tasks/test-contracts.json') };
  const original = { backlog: readFileSync(files.backlog, 'utf8'), contracts: readFileSync(files.contracts, 'utf8') };
  const t: Tracker = { backlog: JSON.parse(original.backlog), contracts: JSON.parse(original.contracts) };
  corrupt(t);
  writeFileSync(files.backlog, JSON.stringify(t.backlog));
  writeFileSync(files.contracts, JSON.stringify(t.contracts));
  try {
    return validate(copy);
  } finally {
    writeFileSync(files.backlog, original.backlog);
    writeFileSync(files.contracts, original.contracts);
  }
}

const task = (t: Tracker, id: string) => t.backlog.tasks.find((x) => x.id === id)!;
const contract = (t: Tracker, id: string) => t.contracts.feature_contracts.find((x) => x.id === id)!;

describe('specification validator', () => {
  it('accepts the real tracker', () => {
    expect(validate(root)).toEqual({ status: 0, errors: [] });
  });

  it.each<[string, (t: Tracker) => void, RegExp]>([
    [
      'only failing command results',
      (t) => {
        for (const e of task(t, 'P0-T01').evidence as { kind: string; exit_code: number }[])
          if (e.kind === 'command') e.exit_code = 1;
      },
      /Done task lacks a passing verify:task P0-T01 result/,
    ],
    [
      'an arbitrary passing command instead of its verify:task run',
      (t) => {
        for (const e of task(t, 'P0-T01').evidence as { kind: string; command: string }[])
          if (e.kind === 'command') e.command = 'true';
      },
      /Done task lacks a passing verify:task P0-T01 result/,
    ],
    [
      'a narrative success claim',
      (t) => (task(t, 'P0-T01').evidence = ['All tests pass, trust me.']),
      /must be structured: P0-T01/,
    ],
    [
      'no passed review',
      (t) => ((task(t, 'P0-T01').review as { status: string }).status = 'not_started'),
      /lacks passed review: P0-T01/,
    ],
    [
      'a missing test file',
      (t) => ((contract(t, 'AT-FND-001').implemented_test_paths as string[])[0] = 'tests/deleted.unit.test.ts'),
      /test path does not exist: tests\/deleted/,
    ],
    [
      'an uncovered required layer',
      (t) => delete (contract(t, 'AT-FND-002').layer_coverage as Record<string, unknown>).authorization,
      /AT-FND-002 required layer lacks tests or a recorded waiver: authorization/,
    ],
    [
      'an empty waiver reason',
      (t) => ((contract(t, 'AT-FND-002').layer_coverage as Record<string, unknown>).authorization = { waived: ' ' }),
      /AT-FND-002 required layer lacks tests or a recorded waiver: authorization/,
    ],
    [
      'a feature with no owning task',
      (t) => (task(t, 'P0-T01').feature_ids = ['FND-001', 'FND-002']),
      /Feature must map to exactly one owning task: FND-003/,
    ],
  ])('rejects %s', (_name, corrupt, expected) => {
    const { status, errors } = validateCorrupted(corrupt);
    expect(status).not.toBe(0);
    expect(errors.join('\n')).toMatch(expected);
  });
});

describe('verify:task', () => {
  function verifyFixture(
    id: string,
    contracts: Record<string, unknown>[],
    acceptance: Record<string, unknown>[],
    extra: { fields?: Record<string, unknown>; tasks?: Record<string, unknown>[] } = {},
  ) {
    const dir = mkdtempSync(join(tmpdir(), 'og-verify-'));
    try {
      const tasks = [{ id, acceptance, ...extra.fields }, ...(extra.tasks ?? [])];
      writeFileSync(join(dir, 'backlog.json'), JSON.stringify({ tasks }));
      writeFileSync(join(dir, 'test-contracts.json'), JSON.stringify({ feature_contracts: contracts }));
      const r = spawnSync('node', ['scripts/verify-task.mjs', id], {
        cwd: root,
        encoding: 'utf8',
        // A fixture is a separate tracker: drop any gate chain inherited from an outer verify:task run.
        env: { ...process.env, TASKS_DIR: dir, VERIFY_TASK_CHAIN: '' },
        timeout: 180_000, // a recursion bug must fail the test, not hang the run
      });
      return { status: r.status, output: r.stdout + r.stderr };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('fails a contract with no tests and a criterion with no contract, without running anything', () => {
    const { status, output } = verifyFixture(
      'FIXTURE-EMPTY',
      [{ id: 'AT-X', feature_id: 'X-001', required_layers: ['unit'], implemented_test_paths: [] }],
      [{ test_contract_id: 'AT-X', criterion: 'x' }, { criterion: 'an uncontracted promise' }],
    );
    expect(status).toBe(1);
    expect(output).toContain('AT-X: no implemented test paths (mandatory test missing).');
    expect(output).toContain('Acceptance criterion has no test contract: an uncontracted promise');
    expect(output).not.toContain('$ pnpm exec vitest');
  });

  it('holds an owner-review criterion open until its review evidence is recorded', () => {
    const review = { criterion: 'owner judges the design slice', owner_review: 'investigation-5' };
    const pending = verifyFixture('FIXTURE-REVIEW', [], [review]);
    expect(pending.status).toBe(1);
    expect(pending.output).toContain('Awaiting owner review: investigation-5');
    expect(pending.output).not.toContain('has no test contract');
    const recorded = verifyFixture('FIXTURE-REVIEW', [], [review], {
      fields: { evidence: [{ kind: 'owner_review', owner_review: 'investigation-5' }] },
    });
    expect(recorded.output).not.toContain('Awaiting owner review');
  });

  it('fails when a mapped file is never collected, even if another file in the run passes', () => {
    const dir = join(root, `node_modules/.og-fixture-${process.pid}`);
    const ghost = relative(root, join(dir, 'ghost.unit.test.ts'));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(root, ghost), "import { it } from 'vitest';\nit('never collected', () => {});\n");
    try {
      const real = 'packages/domain/src/policy.unit.test.ts';
      const { status, output } = verifyFixture(
        'FIXTURE-GHOST',
        [
          {
            id: 'AT-G',
            feature_id: 'G-001',
            required_layers: ['unit'],
            layer_coverage: { unit: [real] },
            implemented_test_paths: [real, ghost],
          },
        ],
        [{ test_contract_id: 'AT-G', criterion: 'g' }],
      );
      expect(status).toBe(1);
      expect(output).toContain(`unit: ${ghost} ran zero tests (not collected?).`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails a phase gate with an unfinished dependency or a recorded blocker, after running its own tests', () => {
    const { status, output } = verifyFixture('FIXTURE-GATE', [], [{ criterion: 'gates carry no feature contracts' }], {
      fields: {
        kind: 'phase_gate',
        depends_on: ['FIXTURE-DEP'],
        gate_test_paths: ['packages/domain/src/policy.unit.test.ts'],
        blockers: [{ summary: 'owner visual review pending' }],
      },
      tasks: [{ id: 'FIXTURE-DEP', status: 'in_progress', acceptance: [] }],
    });
    expect(status).toBe(1);
    expect(output).not.toContain('Acceptance criterion has no test contract');
    expect(output).toContain('passed   FIXTURE-GATE'); // its own tests ran and passed
    expect(output).toContain('gate: dependency FIXTURE-DEP is in_progress, not done.');
    expect(output).toContain('gate: blocked: owner visual review pending');
  });

  it('stops a gate dependency cycle instead of re-verifying forever', () => {
    const gate = (dep: string) => ({
      kind: 'phase_gate',
      status: 'done',
      depends_on: [dep],
      gate_test_paths: ['packages/domain/src/policy.unit.test.ts'],
    });
    const { status, output } = verifyFixture('FIXTURE-CYC-A', [], [{ criterion: 'a' }], {
      fields: gate('FIXTURE-CYC-B'),
      tasks: [{ id: 'FIXTURE-CYC-B', acceptance: [{ criterion: 'b' }], ...gate('FIXTURE-CYC-A') }],
    });
    expect(status).toBe(1);
    expect(output).toContain('gate: dependency cycle FIXTURE-CYC-A -> FIXTURE-CYC-B -> FIXTURE-CYC-A.');
    expect(output).toContain('gate: dependency FIXTURE-CYC-B failed to re-verify.');
  });

  it('fails a phase gate that has no tests of its own', () => {
    const { status, output } = verifyFixture('FIXTURE-GATE-EMPTY', [], [{ criterion: 'x' }], {
      fields: { kind: 'phase_gate', depends_on: [] },
    });
    expect(status).toBe(1);
    expect(output).toContain('FIXTURE-GATE-EMPTY: no implemented test paths (mandatory test missing).');
  });

  it('fails when the only mapped test is skipped, even though the runner exits 0', () => {
    const file = `tests/zz-fixture-skip-${process.pid}.unit.test.ts`;
    writeFileSync(join(root, file), "import { it } from 'vitest';\nit.skip('not really tested', () => {});\n");
    try {
      const { status, output } = verifyFixture(
        'FIXTURE-SKIP',
        [
          {
            id: 'AT-S',
            feature_id: 'S-001',
            required_layers: ['unit'],
            layer_coverage: { unit: [file] },
            implemented_test_paths: [file],
          },
        ],
        [{ test_contract_id: 'AT-S', criterion: 's' }],
      );
      expect(status).toBe(1);
      expect(output).toContain('skipped tests do not count as passing.');
      expect(output).toContain('failed   AT-S');
    } finally {
      rmSync(join(root, file), { force: true });
    }
  });
});
