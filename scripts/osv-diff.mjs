#!/usr/bin/env node
// node scripts/osv-diff.mjs BASE_LOCKFILE HEAD_LOCKFILE
// Pull-request dependency review (FND-005, ADR-020). Scans both lockfiles with OSV-Scanner and fails only on
// vulnerabilities the head adds; ones already on the base branch are left to `pnpm audit:deps` and upgrades.
// A missing base lockfile counts as empty. Any scanner error fails the review, so a broken scan never passes as clean.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';

const OSV_SCANNER = 'ghcr.io/google/osv-scanner:v2.7.0@sha256:4f3b7e2c64b9d38a5febc5a7e4a3dfef1d1362f726dea7a2ef4762b46469fcd0';

const [basePath, headPath] = process.argv.slice(2);
if (!basePath || !headPath) {
  console.error('Usage: node scripts/osv-diff.mjs BASE_LOCKFILE HEAD_LOCKFILE');
  process.exit(2);
}
if (!existsSync(headPath)) {
  console.error(`Dependency review: head lockfile not found: ${headPath}`);
  process.exit(2);
}

// Returns "package@version advisory" keys. The version is part of the key so that a second vulnerable copy of a package
// already on the base is reported; a bump to another version that is still vulnerable is reported too.
function scan(lockfile) {
  const file = resolve(lockfile);
  const run = spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '--quiet',
      '-v',
      `${dirname(file)}:/src:ro`,
      OSV_SCANNER,
      'scan',
      'source',
      '--lockfile',
      `/src/${basename(file)}`,
      '--format',
      'json',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  // Exit 0: no vulnerabilities; 1: vulnerabilities found. Anything else is a scanner failure.
  if (run.status !== 0 && run.status !== 1) {
    console.error(`Dependency review: OSV-Scanner failed on ${lockfile} (exit ${run.status})\n${run.stderr}`);
    process.exit(2);
  }
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    // An uncaught throw would exit 1 and read as "vulnerabilities found"; unreadable output is a scanner failure.
    console.error(`Dependency review: OSV-Scanner output on ${lockfile} is not JSON\n${run.stdout.slice(0, 500)}\n${run.stderr}`);
    process.exit(2);
  }
  const found = new Map();
  for (const { packages = [] } of report.results ?? [])
    for (const { package: pkg, vulnerabilities = [] } of packages)
      for (const vuln of vulnerabilities) {
        const detail = `${pkg.name}@${pkg.version} ${vuln.id}`;
        found.set(detail, `${detail}: ${vuln.summary ?? ''}`);
      }
  return found;
}

const before = existsSync(basePath) ? scan(basePath) : new Map();
const after = scan(headPath);
const added = [...after].filter(([key]) => !before.has(key)).map(([, detail]) => detail);

if (added.length > 0) {
  console.error(`Dependency review: this pull request adds ${added.length} known vulnerabilities:`);
  for (const detail of added) console.error(`  ${detail}`);
  process.exit(1);
}
console.log(`Dependency review: no new vulnerabilities (${after.size} unchanged from the base branch).`);
