import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const WEB_MESSAGE =
  'Web UI must call apps/web/src/server, which applies domain services and policy. Do not reach the database, queue, mail transport or policy directly.';
const WORKER_MESSAGE = 'Worker jobs must call domain services instead of querying the database.';

// FND-003 boundaries. Modules that touch the database, queue or mail transport.
const infrastructure = ['@cool-events/db', '@cool-events/adapters', 'drizzle-orm', 'pg', 'pg-boss', 'nodemailer'];
const pattern = (names, message) => names.map((name) => ({ group: [name, `${name}/*`], message }));
// Relative paths into packages bypass the package-name rules.
const packagePaths = (message) => [{ group: ['**/packages/*/src/**', '**/packages/*/src'], message }];
const noDbProperty = (message) => ['error', { property: 'db', message }];
// FND-010: seed fixtures and the manual clock are for tests only; shipped code takes `now` from its composition root.
const TEST_SUPPORT_MESSAGE = 'Shipped code must not import @cool-events/test-support (fixtures and the manual clock).';
const TEST_FILES = ['**/*.test.ts', '**/*.e2e.ts', '**/*.a11y.ts'];

export default defineConfig(
  {
    ignores: ['**/node_modules/**', '**/.next/**', '**/next-env.d.ts', 'artifacts/**', 'test-results/**', 'playwright-report/**'],
  },
  tseslint.configs.recommended,
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { '@next/next': nextPlugin, 'react-hooks': reactHooks },
    settings: { next: { rootDir: 'apps/web' } },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    // UI, pages, route handlers and actions reach the domain only through apps/web/src/server (server-only).
    files: ['apps/web/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/server/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...pattern(['@cool-events/domain', ...infrastructure], WEB_MESSAGE),
            ...packagePaths(WEB_MESSAGE),
            {
              group: ['@/server/runtime', '@/server/runtime.*', '**/server/runtime', '**/server/runtime.*'],
              message: 'Only src/server modules may use the runtime (it holds the database and queue handles).',
            },
          ],
        },
      ],
      'no-restricted-properties': noDbProperty(WEB_MESSAGE),
    },
  },
  {
    // The domain stays framework-free and depends on ports, not concrete adapters.
    files: ['packages/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: pattern(
            ['next', 'react', 'react-dom', '@cool-events/adapters', 'pg-boss', 'nodemailer'],
            'Domain services must not depend on a UI framework or a concrete adapter; define a port instead.',
          ),
        },
      ],
    },
  },
  {
    // Worker jobs act through domain services, never raw queries.
    files: ['apps/worker/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [...pattern(['@cool-events/db', 'drizzle-orm', 'pg'], WORKER_MESSAGE), ...packagePaths(WORKER_MESSAGE)],
        },
      ],
      'no-restricted-properties': noDbProperty(WORKER_MESSAGE),
    },
  },
  {
    // A separate rule from no-restricted-imports, so it adds to the per-area blocks above instead of replacing them.
    // Every app and package is shipped code except the test-support package itself and test files.
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
    ignores: ['packages/test-support/**', ...TEST_FILES],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@cool-events/test-support', '@cool-events/test-support/*'], message: TEST_SUPPORT_MESSAGE },
            { group: ['**/test-support/src/**', '**/test-support/src'], message: TEST_SUPPORT_MESSAGE },
          ],
        },
      ],
    },
  },
);
