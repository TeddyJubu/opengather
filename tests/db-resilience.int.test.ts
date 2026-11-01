// P0-GATE review fixes R1, R4, R5: the database client survives a killed connection, fails fast on an unresponsive
// server, and the migrator never creates a database it was not told to. Real PostgreSQL.
import { createServer, type Server, type Socket } from 'node:net';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb, sql } from '@opengather/db';
import { migrateDatabase } from '@opengather/db/migrate';
import { checkHealth } from '@opengather/domain';
import { TEST_DATABASE_URL } from './env.ts';

const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
afterAll(() => admin.end());

describe('database client resilience', () => {
  it('keeps the process alive when PostgreSQL kills an idle pooled connection (R1)', async () => {
    const { db, pool } = createDb(TEST_DATABASE_URL, 1);
    try {
      const { rows } = await db.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
      await admin.connect();
      await admin.query('select pg_terminate_backend($1)', [rows[0]!.pid]);
      // The pool drops the dead idle client and emits 'error'; with no listener of its own that is an uncaught exception.
      await expect.poll(() => pool.totalCount).toBe(0);
      await expect(db.execute(sql`select 1`)).resolves.toBeDefined(); // a fresh connection replaces it
    } finally {
      await pool.end();
    }
  });

  it('reports degraded within the connect timeout when the server accepts but never answers (R5)', async () => {
    const sockets: Socket[] = [];
    const silent: Server = createServer((s) => void sockets.push(s));
    await new Promise<void>((r) => silent.listen(0, '127.0.0.1', r));
    const { port } = silent.address() as { port: number };
    const { db, pool } = createDb(`postgres://u:p@127.0.0.1:${port}/x`, 1);
    try {
      const started = Date.now();
      expect(await checkHealth({ db })).toBe('degraded');
      expect(Date.now() - started).toBeLessThan(8_000);
    } finally {
      await pool.end().catch(() => {});
      for (const s of sockets) s.destroy();
      silent.close();
    }
  });
});

describe('migrator (R4)', () => {
  it('refuses to create a missing database unless asked', async () => {
    const missing = TEST_DATABASE_URL.replace(/opengather_test$/, 'opengather_typo_test');
    // Drizzle wraps the driver error; its cause is PostgreSQL's own refusal.
    await expect(migrateDatabase(missing)).rejects.toMatchObject({ cause: { message: expect.stringMatching(/does not exist/) } });
    const { rowCount } = await admin.query('select 1 from pg_database where datname = $1', ['opengather_typo_test']);
    expect(rowCount).toBe(0);
  });
});
