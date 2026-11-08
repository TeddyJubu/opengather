import { migrateDatabase } from './migrate.ts';
import { resolveMode } from './mode.ts';

// Same mode rule as the app (loadConfig): only development and test may create a missing database.
const mode = resolveMode(process.env);
const url = process.env.DATABASE_URL ?? 'postgres://cool_events:cool_events@127.0.0.1:55432/cool_events';
await migrateDatabase(url, { createIfMissing: mode !== 'production' });
console.log(`Migrations applied to ${new URL(url).pathname.slice(1)}`);
