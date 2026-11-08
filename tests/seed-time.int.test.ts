// AT-FND-010: PostgreSQL's tz database agrees with the seed's wall-clock values, and a ManualClock drives a real
// domain service across a time threshold without sleeping.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRuntime, loadConfig, type Runtime } from '@cool-events/adapters';
import { ANONYMOUS, WORKER, WORKER_STALE_AFTER_MS, getSystemStatus, recordWorkerHeartbeat } from '@cool-events/domain';
import { ManualClock, seed } from '@cool-events/test-support';
import { SMTP_URL, TEST_DATABASE_URL } from './env.ts';

const client = new pg.Client(TEST_DATABASE_URL);
let rt: Runtime;

beforeAll(async () => {
  await client.connect();
  rt = createRuntime(loadConfig({ COOL_EVENTS_MODE: 'test', DATABASE_URL: TEST_DATABASE_URL, SMTP_URL }), 'web');
});

afterAll(async () => {
  await Promise.all([client.end(), rt?.close()]);
});

describe('seed time zones in PostgreSQL', () => {
  it.each(seed.events.map((e) => [e.title, e] as const))('%s: stored instants map to the local wall clock', async (_, e) => {
    const { rows } = await client.query<{ local_start: string; local_end: string; elapsed_s: string; wall_s: string }>(
      `select to_char($1::timestamptz at time zone $3, 'YYYY-MM-DD"T"HH24:MI') as local_start,
              to_char($2::timestamptz at time zone $3, 'YYYY-MM-DD"T"HH24:MI') as local_end,
              extract(epoch from $2::timestamptz - $1::timestamptz) as elapsed_s,
              extract(epoch from ($2::timestamptz at time zone $3) - ($1::timestamptz at time zone $3)) as wall_s`,
      [e.startsAt, e.endsAt, e.timeZone],
    );
    const row = rows[0]!;
    expect([row.local_start, row.local_end]).toEqual([e.localStart, e.localEnd]);
    expect(Number(row.elapsed_s)).toBe((Date.parse(e.endsAt) - Date.parse(e.startsAt)) / 1000);
    expect(Number(row.wall_s)).toBe((Date.parse(`${e.localEnd}Z`) - Date.parse(`${e.localStart}Z`)) / 1000);
  });

  it('knows every zone the seed uses, including Asia/Dhaka', async () => {
    const zones = [...new Set([...seed.users, ...seed.events].map((r) => r.timeZone))];
    expect(zones).toContain('Asia/Dhaka');
    const { rows } = await client.query<{ name: string }>('select name from pg_timezone_names where name = any($1)', [zones]);
    expect(rows.map((r) => r.name).sort()).toEqual(zones.sort());
  });
});

describe('controllable clock', () => {
  it('moves a worker from running to stopped by advancing time, not by sleeping', async () => {
    // Later than any heartbeat another test writes, because the status reads the most recent heartbeat.
    const clock = new ManualClock('2030-01-01T00:00:00Z');
    const deps = { ...rt.deps, now: clock.now };
    try {
      await recordWorkerHeartbeat(deps, WORKER, 'int-manual-clock', clock.now());
      expect((await getSystemStatus(deps, ANONYMOUS)).worker.state).toBe('ok');

      clock.advance(WORKER_STALE_AFTER_MS - 1);
      expect((await getSystemStatus(deps, ANONYMOUS)).worker.state).toBe('ok');
      clock.advance(1);
      expect((await getSystemStatus(deps, ANONYMOUS)).worker).toMatchObject({ state: 'down' });
    } finally {
      // A far-future heartbeat would otherwise look fresh to every later test.
      await client.query("delete from worker_heartbeats where worker_id = 'int-manual-clock'");
    }
  });
});
