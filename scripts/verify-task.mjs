#!/usr/bin/env node
// pnpm verify:task -- TASK_ID
// Resolves the task's acceptance contracts to their implemented test paths, runs them with the right runner,
// and reports passed/failed per contract. Fails on: a contract with no tests, a required layer with neither tests nor a
// recorded waiver, an acceptance criterion without a contract, any skipped test, or a runner that ran zero tests.
// A criterion carrying `owner_review` needs a matching `{kind: "owner_review", owner_review}` evidence entry instead.
// A phase gate (kind "phase_gate") has no feature contracts. It runs its own `gate_test_paths`, re-verifies every
// dependency now (each must be done), and fails while any blocker is recorded on it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';

const taskId = process.argv.slice(2).find((a) => a !== '--');
if (!taskId) {
  console.error('Usage: pnpm verify:task -- TASK_ID');
  process.exit(2);
}

// TASKS_DIR lets tests point the script at fixture trackers.
const tasksDir = process.env.TASKS_DIR ?? 'tasks';
const backlog = JSON.parse(readFileSync(`${tasksDir}/backlog.json`, 'utf8'));
const contracts = JSON.parse(readFileSync(`${tasksDir}/test-contracts.json`, 'utf8')).feature_contracts;
const task = backlog.tasks.find((t) => t.id === taskId);
if (!task) {
  console.error(`Unknown task: ${taskId}`);
  process.exit(2);
}

// Runner groups, in execution order. Browser suites need a fresh production build first.
mkdirSync('artifacts/verify', { recursive: true });
const jsonOut = (name) => `artifacts/verify/${taskId}-${name}.json`;

// Each runner writes a JSON report so skipped and zero-test runs can be detected, not just exit codes.
const vitest = (name, files) => [
  'pnpm',
  'exec',
  'vitest',
  'run',
  `--project=${name}`,
  '--reporter=default',
  '--reporter=json',
  `--outputFile.json=${jsonOut(name)}`,
  ...files,
];
const playwright = (name, files) => ['pnpm', 'exec', 'playwright', 'test', `--project=${name}`, '--reporter=list,json', ...files];
// Per-file counts, so a mapped file that was never collected (or ran nothing) cannot hide behind another file's tests.
const vitestCounts = (r) =>
  Object.fromEntries(
    r.testResults.map((t) => [
      relative(process.cwd(), t.name),
      {
        total: t.assertionResults.length,
        skipped: t.assertionResults.filter((a) => !['passed', 'failed'].includes(a.status)).length,
      },
    ]),
  );
const playwrightCounts = (r) => {
  const files = {};
  const walk = (suite, file) => {
    for (const spec of suite.specs ?? [])
      for (const t of spec.tests) {
        const f = (files[file] ??= { total: 0, skipped: 0 });
        f.total++;
        if (t.status === 'skipped') f.skipped++;
      }
    for (const child of suite.suites ?? []) walk(child, file);
  };
  for (const suite of r.suites ?? []) walk(suite, suite.file);
  return files;
};
const RUNNERS = [
  { name: 'unit', match: /\.unit\.test\.ts$/, cmd: vitest, counts: vitestCounts },
  { name: 'integration', match: /\.int\.test\.ts$/, pre: [['pnpm', 'infra:up']], cmd: vitest, counts: vitestCounts },
  {
    name: 'e2e',
    match: /\.e2e\.ts$/,
    pre: [
      ['pnpm', 'infra:up'],
      ['pnpm', 'build'],
    ],
    cmd: playwright,
    counts: playwrightCounts,
  },
  {
    name: 'a11y',
    match: /\.a11y\.ts$/,
    pre: [
      ['pnpm', 'infra:up'],
      ['pnpm', 'build'],
    ],
    cmd: playwright,
    counts: playwrightCounts,
  },
];

const run = (argv, env = {}) => {
  console.log(`\n$ ${argv.join(' ')}`);
  return spawnSync(argv[0], argv.slice(1), { stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;
};

const isGate = task.kind === 'phase_gate';
const problems = [];
for (const a of task.acceptance) {
  // A human gate (ROADMAP "Human gates") is met only by a recorded owner_review evidence entry, never by a test.
  if (a.owner_review) {
    if (!(task.evidence ?? []).some((e) => e.kind === 'owner_review' && e.owner_review === a.owner_review))
      problems.push(`Awaiting owner review: ${a.owner_review}`);
  } else if (!isGate && !a.test_contract_id) problems.push(`Acceptance criterion has no test contract: ${a.criterion}`);
}
const mapped = isGate
  ? [{ id: taskId, implemented_test_paths: task.gate_test_paths ?? [] }]
  : task.acceptance
      .filter((a) => a.test_contract_id)
      .map(
        (a) =>
          contracts.find((c) => c.id === a.test_contract_id) ?? {
            id: a.test_contract_id,
            missing: true,
            implemented_test_paths: [],
          },
      );
if (mapped.length === 0) problems.push(`${taskId} has no acceptance test contracts to verify.`);
const waivers = [];
for (const c of mapped) {
  if (c.missing) problems.push(`${c.id}: contract not found in tasks/test-contracts.json.`);
  for (const layer of c.required_layers ?? []) {
    const cover = c.layer_coverage?.[layer];
    if (typeof cover?.waived === 'string' && cover.waived.trim()) waivers.push(`${c.id} ${layer}: ${cover.waived}`);
    else if (!Array.isArray(cover) || !cover.length)
      problems.push(`${c.id}: required layer "${layer}" has no tests and no recorded waiver.`);
    else
      for (const p of cover)
        if (!c.implemented_test_paths.includes(p))
          problems.push(`${c.id}: ${layer} coverage ${p} is not an implemented test path.`);
  }
  if (!c.implemented_test_paths.length) problems.push(`${c.id}: no implemented test paths (mandatory test missing).`);
  for (const p of c.implemented_test_paths) {
    if (!existsSync(p)) problems.push(`${c.id}: test path does not exist: ${p}`);
    else if (!RUNNERS.some((r) => r.match.test(p))) problems.push(`${c.id}: no runner for ${p}`);
  }
}

const groups = {};
const builtOnce = new Set();
if (problems.length === 0) {
  for (const runner of RUNNERS) {
    const files = [...new Set(mapped.flatMap((c) => c.implemented_test_paths).filter((p) => runner.match.test(p)))];
    if (!files.length) continue;
    let status = 0;
    for (const pre of runner.pre ?? []) {
      const key = pre.join(' ');
      if (builtOnce.has(key)) continue;
      builtOnce.add(key);
      status ||= run(pre);
    }
    rmSync(jsonOut(runner.name), { force: true });
    status ||= run(runner.cmd(runner.name, files), { PLAYWRIGHT_JSON_OUTPUT_FILE: jsonOut(runner.name) });
    const byFile = existsSync(jsonOut(runner.name))
      ? runner.counts(JSON.parse(readFileSync(jsonOut(runner.name), 'utf8')))
      : null;
    if (!byFile) problems.push(`${runner.name}: no JSON report produced.`);
    const counts = { total: 0, skipped: 0 };
    for (const file of files) {
      // Playwright reports paths relative to its testDir, Vitest relative to the repo root.
      const key = byFile && Object.keys(byFile).find((k) => file === k || file.endsWith(`/${k}`));
      const c = key ? byFile[key] : { total: 0, skipped: 0 };
      counts.total += c.total;
      counts.skipped += c.skipped;
      if (byFile && c.total === 0) problems.push(`${runner.name}: ${file} ran zero tests (not collected?).`);
      if (c.skipped > 0)
        problems.push(`${runner.name}: ${c.skipped} skipped test(s) in ${file}; skipped tests do not count as passing.`);
    }
    const ok = status === 0 && byFile && !problems.some((p) => p.startsWith(`${runner.name}:`));
    groups[runner.name] = { files, exit_code: status, ...counts, passed: Boolean(ok) };
  }
}

// Gate checks run after the gate's own tests, so a blocked gate still reports what does pass.
const dependencies = {};
if (isGate) {
  // Gates re-verify gates, so carry the chain of tasks being verified and refuse a repeat instead of recursing forever.
  const chain = [...(process.env.VERIFY_TASK_CHAIN ?? '').split(',').filter(Boolean), taskId];
  for (const dep of task.depends_on ?? []) {
    if (chain.includes(dep)) {
      dependencies[dep] = 'cycle';
      problems.push(`gate: dependency cycle ${[...chain, dep].join(' -> ')}.`);
      continue;
    }
    const d = backlog.tasks.find((t) => t.id === dep);
    if (d?.status !== 'done') {
      dependencies[dep] = d?.status ?? 'missing';
      problems.push(`gate: dependency ${dep} is ${dependencies[dep]}, not done.`);
      continue;
    }
    const status = run([process.execPath, process.argv[1], dep], { VERIFY_TASK_CHAIN: chain.join(',') });
    dependencies[dep] = status === 0 ? 'passed' : 'failed';
    if (status !== 0) problems.push(`gate: dependency ${dep} failed to re-verify.`);
  }
  for (const b of task.blockers ?? []) problems.push(`gate: blocked: ${typeof b === 'string' ? b : b.summary}`);
}

const groupOf = (p) => RUNNERS.find((r) => r.match.test(p))?.name;
const results = mapped.map((c) => {
  const ok = c.implemented_test_paths.map((p) => groups[groupOf(p)]?.passed === true);
  const clean = !problems.some((p) => p.startsWith(`${c.id}:`));
  return {
    contract: c.id,
    feature: c.feature_id,
    status: clean && ok.length && ok.every(Boolean) ? 'passed' : 'failed',
    tests: c.implemented_test_paths,
  };
});
const passed = problems.length === 0 && results.every((r) => r.status === 'passed');

const report = {
  task: taskId,
  recorded_at: new Date().toISOString(),
  environment: `${process.platform}-${process.arch} node ${process.version}`,
  result: passed ? 'passed' : 'failed',
  problems,
  waivers,
  runners: groups,
  ...(isGate && { dependencies }),
  contracts: results,
};
const out = `artifacts/verify/${taskId}.json`;
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');

console.log(`\nverify:task ${taskId}: ${report.result.toUpperCase()}`);
for (const p of problems) console.log(`  problem  ${p}`);
for (const w of waivers) console.log(`  waived   ${w}`);
for (const r of results) console.log(`  ${r.status.padEnd(7)}  ${r.contract} (${r.feature ?? 'gate'})`);
console.log(`Report: ${out}`);
process.exit(passed ? 0 : 1);
