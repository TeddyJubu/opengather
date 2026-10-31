#!/usr/bin/env node
// pnpm verify:task -- TASK_ID
// Resolves the task's acceptance contracts to their implemented test paths, runs them with the right runner,
// and reports passed/failed per contract. Fails on: a contract with no tests, a required layer with neither tests nor a
// recorded waiver, an acceptance criterion without a contract, any skipped test, or a runner that ran zero tests.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const taskId = process.argv.slice(2).find((a) => a !== '--');
if (!taskId) {
  console.error('Usage: pnpm verify:task -- TASK_ID');
  process.exit(2);
}

const backlog = JSON.parse(readFileSync('tasks/backlog.json', 'utf8'));
const contracts = JSON.parse(readFileSync('tasks/test-contracts.json', 'utf8')).feature_contracts;
const task = backlog.tasks.find((t) => t.id === taskId);
if (!task) {
  console.error(`Unknown task: ${taskId}`);
  process.exit(2);
}

// Runner groups, in execution order. Browser suites need a fresh production build first.
mkdirSync('artifacts/verify', { recursive: true });
const jsonOut = (name) => `artifacts/verify/${taskId}-${name}.json`;

// Each runner writes a JSON report so skipped and zero-test runs can be detected, not just exit codes.
const vitest = (name, files) => ['pnpm', 'exec', 'vitest', 'run', `--project=${name}`, '--reporter=default', '--reporter=json', `--outputFile.json=${jsonOut(name)}`, ...files];
const playwright = (name, files) => ['pnpm', 'exec', 'playwright', 'test', `--project=${name}`, '--reporter=list,json', ...files];
const vitestCounts = (r) => ({ total: r.numTotalTests, skipped: r.numPendingTests + r.numTodoTests });
const playwrightCounts = (r) => ({ total: r.stats.expected + r.stats.unexpected + r.stats.flaky + r.stats.skipped, skipped: r.stats.skipped });
const RUNNERS = [
  { name: 'unit', match: /\.unit\.test\.ts$/, cmd: vitest, counts: vitestCounts },
  { name: 'integration', match: /\.int\.test\.ts$/, pre: [['pnpm', 'infra:up']], cmd: vitest, counts: vitestCounts },
  { name: 'e2e', match: /\.e2e\.ts$/, pre: [['pnpm', 'infra:up'], ['pnpm', 'build']], cmd: playwright, counts: playwrightCounts },
  { name: 'a11y', match: /\.a11y\.ts$/, pre: [['pnpm', 'infra:up'], ['pnpm', 'build']], cmd: playwright, counts: playwrightCounts },
];

const run = (argv, env = {}) => {
  console.log(`\n$ ${argv.join(' ')}`);
  return spawnSync(argv[0], argv.slice(1), { stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;
};

const problems = [];
for (const a of task.acceptance) if (!a.test_contract_id) problems.push(`Acceptance criterion has no test contract: ${a.criterion}`);
const mapped = task.acceptance.filter((a) => a.test_contract_id).map((a) => contracts.find((c) => c.id === a.test_contract_id) ?? { id: a.test_contract_id, missing: true, implemented_test_paths: [] });
if (mapped.length === 0) problems.push(`${taskId} has no acceptance test contracts to verify.`);
const waivers = [];
for (const c of mapped) {
  if (c.missing) problems.push(`${c.id}: contract not found in tasks/test-contracts.json.`);
  for (const layer of c.required_layers ?? []) {
    const cover = c.layer_coverage?.[layer];
    if (cover?.waived) waivers.push(`${c.id} ${layer}: ${cover.waived}`);
    else if (!Array.isArray(cover) || !cover.length) problems.push(`${c.id}: required layer "${layer}" has no tests and no recorded waiver.`);
    else for (const p of cover) if (!c.implemented_test_paths.includes(p)) problems.push(`${c.id}: ${layer} coverage ${p} is not an implemented test path.`);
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
    const counts = existsSync(jsonOut(runner.name)) ? runner.counts(JSON.parse(readFileSync(jsonOut(runner.name), 'utf8'))) : null;
    if (!counts) problems.push(`${runner.name}: no JSON report produced.`);
    else if (counts.total === 0) problems.push(`${runner.name}: ran zero tests.`);
    else if (counts.skipped > 0) problems.push(`${runner.name}: ${counts.skipped} skipped test(s); skipped tests do not count as passing.`);
    const ok = status === 0 && counts && counts.total > 0 && counts.skipped === 0;
    groups[runner.name] = { files, exit_code: status, ...counts, passed: Boolean(ok) };
  }
}

const groupOf = (p) => RUNNERS.find((r) => r.match.test(p))?.name;
const results = mapped.map((c) => {
  const ok = c.implemented_test_paths.map((p) => groups[groupOf(p)]?.passed === true);
  const clean = !problems.some((p) => p.startsWith(`${c.id}:`));
  return { contract: c.id, feature: c.feature_id, status: clean && ok.length && ok.every(Boolean) ? 'passed' : 'failed', tests: c.implemented_test_paths };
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
  contracts: results,
};
const out = `artifacts/verify/${taskId}.json`;
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');

console.log(`\nverify:task ${taskId}: ${report.result.toUpperCase()}`);
for (const p of problems) console.log(`  problem  ${p}`);
for (const w of waivers) console.log(`  waived   ${w}`);
for (const r of results) console.log(`  ${r.status.padEnd(7)}  ${r.contract} (${r.feature})`);
console.log(`Report: ${out}`);
process.exit(passed ? 0 : 1);
