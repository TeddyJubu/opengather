import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// One row per worker process; the web reads it to show whether a worker is alive.
export const workerHeartbeats = pgTable('worker_heartbeats', {
  workerId: text('worker_id').primaryKey(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
});
