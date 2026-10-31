// AT-FND-004: tests run the committed SQL migrations against a disposable PostgreSQL, and the schema cannot drift from them.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TEST_DATABASE_URL } from './env.ts';

const dbPackage = join(import.meta.dirname, '../packages/db');
const journal = JSON.parse(readFileSync(join(dbPackage, 'migrations/meta/_journal.json'), 'utf8')) as {
  entries: { tag: string }[];
};
const client = new pg.Client({ connectionString: TEST_DATABASE_URL });

beforeAll(() => client.connect());
afterAll(() => client.end());

describe('committed migrations on real PostgreSQL', () => {
  it('runs against PostgreSQL itself, not a substitute engine', async () => {
    const { rows } = await client.query<{ v: string }>("select current_setting('server_version_num') as v");
    expect(Number(rows[0]!.v)).toBeGreaterThanOrEqual(180000);
  });

  it('applied every committed migration exactly once', async () => {
    const { rows } = await client.query('select hash from drizzle.__drizzle_migrations');
    expect(rows).toHaveLength(journal.entries.length);
    expect(readdirSync(join(dbPackage, 'migrations')).filter((f) => f.endsWith('.sql'))).toHaveLength(journal.entries.length);
  });

  it('produced the tables and constraints the schema declares', async () => {
    const { rows } = await client.query(
      `select column_name, data_type, is_nullable from information_schema.columns
       where table_name = 'worker_heartbeats' order by ordinal_position`,
    );
    expect(rows).toEqual([
      { column_name: 'worker_id', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'started_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
      { column_name: 'last_seen_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
    ]);
    const pk = await client.query(
      "select 1 from information_schema.table_constraints where table_name = 'worker_heartbeats' and constraint_type = 'PRIMARY KEY'",
    );
    expect(pk.rowCount).toBe(1);
  });
});

describe('schema drift', () => {
  it('has no schema change missing from the committed migrations', () => {
    const out = mkdtempSync(join(tmpdir(), 'og-drift-'));
    try {
      cpSync(join(dbPackage, 'migrations'), out, { recursive: true });
      // drizzle-kit prefixes "./" to --out, so it must be relative to the package.
      execFileSync(
        'pnpm',
        [
          'exec',
          'drizzle-kit',
          'generate',
          '--dialect=postgresql',
          '--schema=./src/schema.ts',
          `--out=${relative(dbPackage, out)}`,
        ],
        {
          cwd: dbPackage,
          stdio: 'pipe',
        },
      );
      expect(readdirSync(out).filter((f) => f.endsWith('.sql'))).toHaveLength(journal.entries.length);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
