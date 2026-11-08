import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** A query runner: the pool, or a caller's transaction. */
export type Q = Db | Tx;

export function createDb(connectionString: string, max = 10): { db: Db; pool: pg.Pool } {
  // Bounded connect time, so a database that drops packets makes health checks fail fast instead of hanging.
  const pool = new pg.Pool({ connectionString, max, connectionTimeoutMillis: 5_000 });
  // An idle client dying (database restart, network cut) is re-emitted on the pool; unhandled, it kills the process.
  pool.on('error', (err) => console.error('[pg-pool] idle client error', err.message));
  return { db: drizzle(pool, { schema }), pool };
}
