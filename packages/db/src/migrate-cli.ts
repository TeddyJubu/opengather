import { migrateDatabase } from './migrate.ts';

const url = process.env.DATABASE_URL ?? 'postgres://opengather:opengather@127.0.0.1:55432/opengather';
await migrateDatabase(url);
console.log(`Migrations applied to ${new URL(url).pathname.slice(1)}`);
