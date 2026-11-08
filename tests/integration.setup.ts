import { recreateDatabase } from '@cool-events/db/migrate';
import { TEST_DATABASE_URL } from './env.ts';

// A fresh database each run proves the committed migrations apply to an empty PostgreSQL.
export default async function setup() {
  try {
    await recreateDatabase(TEST_DATABASE_URL);
  } catch (err) {
    throw new Error(`Integration tests need the local services. Run "pnpm infra:up". Cause: ${String(err)}`);
  }
}
