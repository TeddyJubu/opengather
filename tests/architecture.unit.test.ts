// AT-FND-003: UI cannot reach the database, queue, mail transport or policy directly; the domain stays framework-free.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const eslint = new ESLint({ cwd: root });

const BOUNDARY_RULES = new Set([
  'no-restricted-imports',
  '@typescript-eslint/no-restricted-imports',
  'no-restricted-properties',
  '@typescript-eslint/no-require-imports',
]);

async function restrictedImports(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: join(root, filePath) });
  return result!.messages.filter((m) => m.ruleId && BOUNDARY_RULES.has(m.ruleId));
}

describe('import boundaries', () => {
  it.each([
    ['apps/web/app/page.tsx', "import { createDb } from '@cool-events/db';"],
    ['apps/web/app/events/page.tsx', "import { can } from '@cool-events/domain';"],
    ['apps/web/app/api/v1/x/route.ts', "import pg from 'pg';"],
    ['apps/web/app/components/x.tsx', "import { sql } from 'drizzle-orm';"],
    ['apps/web/app/x.tsx', "import { createRuntime } from '@cool-events/adapters';"],
    ['packages/domain/src/x.ts', "import { NextResponse } from 'next/server';"],
    ['packages/domain/src/x.ts', "import { useState } from 'react';"],
    ['packages/domain/src/x.ts', "import { createSmtpEmail } from '@cool-events/adapters';"],
    ['apps/worker/src/x.ts', "import { sql } from 'drizzle-orm';"],
    ['apps/worker/src/x.ts', "import { latestWorkerHeartbeat } from '@cool-events/db';"],
    ['apps/web/app/x/page.tsx', "import { runtime } from '@/server/runtime';"],
    // P0-GATE review R6: the explicit extension (allowed by allowImportingTsExtensions) must not slip past the rule.
    ['apps/web/app/x/page.tsx', "import { runtime } from '@/server/runtime.ts';"],
    ['apps/web/app/x/page.tsx', "import { runtime } from '../../src/server/runtime.ts';"],
    ['apps/web/app/x/page.tsx', "import { createDb } from '../../../../packages/db/src/client.ts';"],
    ['apps/web/app/x/page.tsx', "const db = require('@cool-events/db');"],
    ['apps/web/app/x/page.tsx', 'export const leak = (rt: { deps: { db: unknown } }) => rt.deps.db;'],
    ['apps/worker/src/x.ts', "import { ping } from '../../../packages/db/src/repositories.ts';"],
    ['apps/worker/src/x.ts', 'export const leak = (rt: { deps: { db: unknown } }) => rt.deps.db;'],
    // AT-FND-010: fixtures and the manual clock stay out of shipped code.
    ['apps/web/app/x/page.tsx', "import { ManualClock } from '@cool-events/test-support';"],
    ['apps/web/src/server/x.ts', "import { seed } from '@cool-events/test-support';"],
    ['apps/worker/src/x.ts', "import { ManualClock } from '@cool-events/test-support';"],
    ['packages/domain/src/x.ts', "import { ManualClock } from '@cool-events/test-support';"],
    ['packages/adapters/src/x.ts', "import { seed } from '@cool-events/test-support';"],
    ['packages/db/src/x.ts', "import { seed } from '@cool-events/test-support';"],
    ['packages/domain/src/x.ts', "import { seed } from '../../test-support/src/seed.ts';"],
    ['packages/contracts/src/x.ts', "import { ManualClock } from '@cool-events/test-support';"],
  ])('rejects %s importing infrastructure: %s', async (file, code) => {
    expect(await restrictedImports(file, code)).toHaveLength(1);
  });

  it('allows the server-only web layer to call domain services', async () => {
    expect(await restrictedImports('apps/web/src/server/x.ts', "import { getSystemStatus } from '@cool-events/domain';")).toEqual(
      [],
    );
  });

  it.each(['tests/x.int.test.ts', 'packages/domain/src/x.unit.test.ts', 'apps/worker/src/x.unit.test.ts', 'e2e/x.e2e.ts'])(
    'lets the test file %s use the fixtures and manual clock',
    async (file) => {
      expect(await restrictedImports(file, "import { ManualClock } from '@cool-events/test-support';")).toEqual([]);
    },
  );

  it('finds no boundary violation in the actual source tree', async () => {
    const results = await eslint.lintFiles(['apps', 'packages']);
    const violations = results.flatMap((r) =>
      r.messages.filter((m) => m.ruleId && BOUNDARY_RULES.has(m.ruleId)).map((m) => `${r.filePath}:${m.line}`),
    );
    expect(violations).toEqual([]);
  });

  it('marks every web server module server-only so a client bundle cannot include it', () => {
    const dir = join(root, 'apps/web/src/server');
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(readFileSync(join(dir, f), 'utf8'), f).toMatch(/^import 'server-only';/);
  });
});
