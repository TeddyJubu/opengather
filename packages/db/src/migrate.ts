import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { createDb } from './client.ts';

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

function split(connectionString: string) {
  const url = new URL(connectionString);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`Refusing unexpected database name: ${name}`);
  url.pathname = '/postgres';
  return { name, adminUrl: url.toString() };
}

async function admin<T>(adminUrl: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

// Applies committed SQL migrations. Creating a missing database is a local/test convenience only: in production a typo
// in DATABASE_URL must fail, not silently migrate a new empty database.
export async function migrateDatabase(connectionString: string, { createIfMissing = false } = {}): Promise<void> {
  const { name, adminUrl } = split(connectionString);
  if (createIfMissing)
    await admin(adminUrl, async (c) => {
      const { rowCount } = await c.query('select 1 from pg_database where datname = $1', [name]);
      if (!rowCount) await c.query(`create database "${name}"`);
    });
  const { db, pool } = createDb(connectionString, 1);
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await pool.end();
  }
}

/** Drops and recreates a disposable test database. Refuses any name not ending in _test or _e2e. */
export async function recreateDatabase(connectionString: string): Promise<void> {
  const { name, adminUrl } = split(connectionString);
  if (!/_(test|e2e)$/.test(name)) throw new Error(`Refusing to drop non-test database: ${name}`);
  await admin(adminUrl, (c) => c.query(`drop database if exists "${name}" with (force)`));
  await migrateDatabase(connectionString, { createIfMissing: true });
}
