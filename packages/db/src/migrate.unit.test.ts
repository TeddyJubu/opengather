// AT-FND-004: the disposable-database helper refuses to drop anything that is not a test database.
// Each refusal happens before any connection, so a reachable server is never touched.
import { describe, expect, it } from 'vitest';
import { recreateDatabase } from './migrate.ts';

const url = (name: string) => `postgres://cool_events:cool_events@127.0.0.1:1/${name}`;

describe('recreateDatabase guard', () => {
  it.each(['cool_events', 'postgres', 'cool_events_prod', 'test', 'cool_events_testing'])('refuses to drop %s', async (name) => {
    await expect(recreateDatabase(url(name))).rejects.toThrow(/Refusing to drop non-test database/);
  });

  it('refuses names that could inject SQL', async () => {
    await expect(recreateDatabase(url('x_test";drop%20database%20cool_events;--'))).rejects.toThrow(
      /Refusing unexpected database name/,
    );
  });

  it('accepts a _test name and only then tries to connect', async () => {
    await expect(recreateDatabase(url('cool_events_test'))).rejects.toThrow(/connect/);
  });
});
