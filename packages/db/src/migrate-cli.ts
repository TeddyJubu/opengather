import { migrateDatabase } from './migrate.ts';

const mode = process.env.OPENGATHER_MODE;
const url = process.env.DATABASE_URL ?? 'postgres://opengather:opengather@127.0.0.1:55432/opengather';
await migrateDatabase(url, { createIfMissing: mode === 'development' || mode === 'test' });
console.log(`Migrations applied to ${new URL(url).pathname.slice(1)}`);
