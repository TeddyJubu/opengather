import { z } from 'zod';
import { PRODUCT_NAME, type DeploymentMode } from '@opengather/domain';

// Loopback defaults matching infra/compose.yaml, so a clean checkout runs without a .env file.
const LOCAL = {
  DATABASE_URL: 'postgres://opengather:opengather@127.0.0.1:55432/opengather',
  SMTP_URL: 'smtp://127.0.0.1:51025',
  MAIL_FROM: `${PRODUCT_NAME} <no-reply@opengather.localhost>`,
  MAIL_DIAGNOSTIC_TO: 'diagnostics@opengather.localhost',
  MAIL_CAPTURE_UI_URL: 'http://127.0.0.1:58025',
};

export interface Config {
  mode: DeploymentMode;
  databaseUrl: string;
  smtpUrl: string;
  mailFrom: string;
  diagnosticRecipient: string;
  /** Local mail-capture inbox, shown to developers only. */
  mailCaptureUiUrl: string | null;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  // Fail safe: an unset mode is production unless Node itself was started in development or test (next dev, vitest,
  // the worker's dev script). A bare `node src/main.ts` on a server therefore never falls back to loopback defaults.
  const mode = z
    .enum(['development', 'test', 'production'])
    .parse(env.OPENGATHER_MODE ?? (env.NODE_ENV === 'development' || env.NODE_ENV === 'test' ? 'development' : 'production'));
  // A production build in a local mode would expose diagnostics and loopback defaults; only the e2e suite may opt out.
  if (
    env.NODE_ENV === 'production' &&
    mode !== 'production' &&
    !(mode === 'test' && env.OPENGATHER_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD === '1')
  ) {
    throw new Error(`OPENGATHER_MODE=${mode} is not allowed with NODE_ENV=production. Set OPENGATHER_MODE=production.`);
  }
  const local = mode !== 'production';
  const value = (key: keyof typeof LOCAL) => (local ? z.string().min(1).default(LOCAL[key]) : z.string().min(1));
  const e = z
    .object({
      DATABASE_URL: value('DATABASE_URL').pipe(z.url({ protocol: /^postgres(ql)?$/ })),
      SMTP_URL: value('SMTP_URL').pipe(z.url({ protocol: /^smtps?$/ })),
      MAIL_FROM: value('MAIL_FROM'),
      MAIL_DIAGNOSTIC_TO: value('MAIL_DIAGNOSTIC_TO').pipe(z.email()),
      MAIL_CAPTURE_UI_URL: local ? z.url().default(LOCAL.MAIL_CAPTURE_UI_URL) : z.url().optional(),
    })
    .parse(env);
  return {
    mode,
    databaseUrl: e.DATABASE_URL,
    smtpUrl: e.SMTP_URL,
    mailFrom: e.MAIL_FROM,
    diagnosticRecipient: e.MAIL_DIAGNOSTIC_TO,
    mailCaptureUiUrl: local ? (e.MAIL_CAPTURE_UI_URL ?? null) : null,
  };
}
