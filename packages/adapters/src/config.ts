import { isIP } from 'node:net';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { resolveMode } from '@cool-events/db';
import { DEFAULT_AUTH_LIMITS, PRODUCT_NAME, type AuthLimits, type DeploymentMode } from '@cool-events/domain';

// Loopback defaults matching infra/compose.yaml, so a clean checkout runs without a .env file.
const LOCAL = {
  DATABASE_URL: 'postgres://cool_events:cool_events@127.0.0.1:55432/cool_events',
  SMTP_URL: 'smtp://127.0.0.1:51025',
  MAIL_FROM: `${PRODUCT_NAME} <no-reply@cool-events.localhost>`,
  MAIL_DIAGNOSTIC_TO: 'diagnostics@cool-events.localhost',
  MAIL_CAPTURE_UI_URL: 'http://127.0.0.1:58025',
  PUBLIC_URL: 'http://127.0.0.1:3210',
  // Local modes only: production refuses to start without its own AUTH_SECRET.
  AUTH_SECRET: 'cool-events-local-development-secret-do-not-use-in-production',
};

const LIMIT_ENV: Record<keyof AuthLimits, string> = {
  codeTtlSeconds: 'AUTH_CODE_TTL_SECONDS',
  codeAttempts: 'AUTH_CODE_ATTEMPTS',
  resendDelaySeconds: 'AUTH_RESEND_DELAY_SECONDS',
  codesPerRecipientPerHour: 'AUTH_CODES_PER_RECIPIENT_PER_HOUR',
  codesPerAddressPerHour: 'AUTH_CODES_PER_ADDRESS_PER_HOUR',
  codesPerInstancePerHour: 'AUTH_CODES_PER_INSTANCE_PER_HOUR',
  requestsPerIpPerMinute: 'AUTH_REQUESTS_PER_IP_PER_MINUTE',
  guestSessionTtlSeconds: 'AUTH_GUEST_SESSION_TTL_SECONDS',
};

export interface Config {
  mode: DeploymentMode;
  databaseUrl: string;
  smtpUrl: string;
  mailFrom: string;
  diagnosticRecipient: string;
  /** Local mail-capture inbox, shown to developers only. */
  mailCaptureUiUrl: string | null;
  /** The origin browsers use; auth cookies and origin checks are bound to it. */
  publicUrl: string;
  authSecret: string;
  authLimits: AuthLimits;
  /** Reverse-proxy addresses or CIDR ranges whose X-Forwarded-For entries are stripped to find the client. */
  trustedProxies: string[];
  /** Private media directory (absolute, outside the public web root), shared by the web and worker processes. */
  storageRoot: string;
  /** A fixed sign-in code for the DEMO_ACCOUNTS addresses only, or null (the default) to treat them like anyone else. */
  demoSignInCode: string | null;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const mode: DeploymentMode = resolveMode(env);
  const local = mode !== 'production';
  const value = (key: keyof typeof LOCAL) => (local ? z.string().min(1).default(LOCAL[key]) : z.string().min(1));
  const e = z
    .object({
      DATABASE_URL: value('DATABASE_URL').pipe(z.url({ protocol: /^postgres(ql)?$/ })),
      SMTP_URL: value('SMTP_URL').pipe(z.url({ protocol: /^smtps?$/ })),
      MAIL_FROM: value('MAIL_FROM'),
      MAIL_DIAGNOSTIC_TO: value('MAIL_DIAGNOSTIC_TO').pipe(z.email()),
      MAIL_CAPTURE_UI_URL: local ? z.url().default(LOCAL.MAIL_CAPTURE_UI_URL) : z.url().optional(),
      // Production serves auth cookies over HTTPS only; plain http is allowed for a loopback origin (local testing).
      PUBLIC_URL: value('PUBLIC_URL').pipe(
        z
          .url({ protocol: /^https?$/ })
          .refine(
            (u) => local || u.startsWith('https://') || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(u),
            'must use https',
          ),
      ),
      AUTH_SECRET: value('AUTH_SECRET').pipe(z.string().min(32)),
      // Better Auth only warns about a malformed entry and then ignores it, which would put every client behind the
      // proxy into one rate-limit bucket. Refuse to start instead.
      AUTH_TRUSTED_PROXIES: z
        .string()
        .default('')
        .transform((v) =>
          v
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean),
        )
        .refine((list) => list.every(isProxyEntry), 'each entry must be an IP address or CIDR range'),
      // Absolute, because the web and worker run from different directories and must find the same files.
      // ponytail: local modes default to a temp directory; production must name durable storage.
      STORAGE_ROOT: (local ? z.string().min(1).default(join(tmpdir(), 'cool-events-media')) : z.string().min(1)).refine(
        isAbsolute,
        'must be an absolute path',
      ),
      // Owner opt-in, any mode. Six digits because that is what the sign-in form accepts; the usual attempt and resend
      // budgets still apply to it. Leave unset to turn the demo accounts off.
      DEMO_SIGN_IN_CODE: z
        .string()
        .regex(/^\d{6}$/, 'must be 6 digits')
        .optional(),
    })
    .parse(env);
  const limit = z.coerce.number().int().positive();
  const authLimits = Object.fromEntries(
    Object.entries(LIMIT_ENV).map(([k, name]) => [k, limit.default(DEFAULT_AUTH_LIMITS[k as keyof AuthLimits]).parse(env[name])]),
  ) as unknown as AuthLimits;
  return {
    mode,
    databaseUrl: e.DATABASE_URL,
    smtpUrl: e.SMTP_URL,
    mailFrom: e.MAIL_FROM,
    diagnosticRecipient: e.MAIL_DIAGNOSTIC_TO,
    mailCaptureUiUrl: local ? (e.MAIL_CAPTURE_UI_URL ?? null) : null,
    publicUrl: e.PUBLIC_URL,
    authSecret: e.AUTH_SECRET,
    authLimits,
    trustedProxies: e.AUTH_TRUSTED_PROXIES,
    storageRoot: e.STORAGE_ROOT,
    demoSignInCode: e.DEMO_SIGN_IN_CODE ?? null,
  };
}

function isProxyEntry(entry: string): boolean {
  const [ip = '', prefix, ...rest] = entry.split('/');
  const family = isIP(ip);
  if (!family || rest.length) return false;
  return prefix === undefined || (/^\d+$/.test(prefix) && Number(prefix) <= (family === 4 ? 32 : 128));
}
