import { isAbsolute } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('runs a clean checkout with loopback defaults and no credentials', () => {
    const c = loadConfig({ NODE_ENV: 'development' });
    expect(c.mode).toBe('development');
    expect(c.databaseUrl).toBe('postgres://cool_events:cool_events@127.0.0.1:55432/cool_events');
    expect(c.smtpUrl).toBe('smtp://127.0.0.1:51025');
    expect(c.mailCaptureUiUrl).toBe('http://127.0.0.1:58025');
  });

  it('leaves the demo accounts off unless a 6-digit DEMO_SIGN_IN_CODE is set', () => {
    expect(loadConfig({ NODE_ENV: 'development' }).demoSignInCode).toBeNull();
    expect(loadConfig({ NODE_ENV: 'development', DEMO_SIGN_IN_CODE: '402817' }).demoSignInCode).toBe('402817');
    expect(() => loadConfig({ NODE_ENV: 'development', DEMO_SIGN_IN_CODE: '1234' })).toThrow(/6 digits/);
  });

  it('treats an unset mode under a production Node build as production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
  });

  it('treats an unset mode with no NODE_ENV (a bare `node src/main.ts`) as production, not development', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: 'postgres://u:p@db.example/og' })).toThrow(/SMTP_URL/);
  });

  it('requires explicit settings in production and never exposes the capture inbox', () => {
    const c = loadConfig({
      COOL_EVENTS_MODE: 'production',
      DATABASE_URL: 'postgres://app:secret@db:5432/cool_events',
      SMTP_URL: 'smtps://mailer:secret@smtp.example.org:465',
      MAIL_FROM: 'Events <events@example.org>',
      MAIL_DIAGNOSTIC_TO: 'ops@example.org',
      MAIL_CAPTURE_UI_URL: 'http://127.0.0.1:58025',
      PUBLIC_URL: 'https://events.example.org',
      AUTH_SECRET: 'x'.repeat(32),
      STORAGE_ROOT: '/var/lib/cool-events/media',
    });
    expect(c.mode).toBe('production');
    expect(c.storageRoot).toBe('/var/lib/cool-events/media');
    expect(c.mailCaptureUiUrl).toBeNull();
  });

  it('refuses production without its own auth secret and public origin, never falling back to the local secret', () => {
    const prod = {
      COOL_EVENTS_MODE: 'production',
      DATABASE_URL: 'postgres://app:secret@db:5432/cool_events',
      SMTP_URL: 'smtps://mailer:secret@smtp.example.org:465',
      MAIL_FROM: 'Events <events@example.org>',
      MAIL_DIAGNOSTIC_TO: 'ops@example.org',
      PUBLIC_URL: 'https://events.example.org',
      STORAGE_ROOT: '/var/lib/cool-events/media',
    };
    expect(() => loadConfig(prod)).toThrow(/AUTH_SECRET/);
    expect(() => loadConfig({ ...prod, AUTH_SECRET: 'too-short' })).toThrow(/AUTH_SECRET/);
    expect(() => loadConfig({ ...prod, PUBLIC_URL: undefined, AUTH_SECRET: 'x'.repeat(32) })).toThrow(/PUBLIC_URL/);
    // Auth cookies need https in production; only a loopback origin may use plain http (local production testing).
    expect(() => loadConfig({ ...prod, PUBLIC_URL: 'http://events.example.org', AUTH_SECRET: 'x'.repeat(32) })).toThrow(/https/);
    expect(loadConfig({ ...prod, PUBLIC_URL: 'http://127.0.0.1:3212', AUTH_SECRET: 'x'.repeat(32) }).publicUrl).toBe(
      'http://127.0.0.1:3212',
    );
  });

  it('requires an absolute media directory in production; local modes default to an absolute temp path', () => {
    const prod = {
      COOL_EVENTS_MODE: 'production',
      DATABASE_URL: 'postgres://app:secret@db:5432/cool_events',
      SMTP_URL: 'smtps://mailer:secret@smtp.example.org:465',
      MAIL_FROM: 'Events <events@example.org>',
      MAIL_DIAGNOSTIC_TO: 'ops@example.org',
      PUBLIC_URL: 'https://events.example.org',
      AUTH_SECRET: 'x'.repeat(32),
    };
    expect(() => loadConfig(prod)).toThrow(/STORAGE_ROOT/);
    // Relative paths would resolve differently in the web and worker processes, so they never see the same files.
    expect(() => loadConfig({ ...prod, STORAGE_ROOT: 'data/media' })).toThrow(/STORAGE_ROOT/);
    const local = loadConfig({ NODE_ENV: 'development' }).storageRoot;
    expect(isAbsolute(local)).toBe(true);
    expect(local.endsWith('cool-events-media')).toBe(true);
  });

  it('trusts forwarded client addresses only from configured proxies', () => {
    expect(loadConfig({ NODE_ENV: 'development' }).trustedProxies).toEqual([]);
    expect(loadConfig({ NODE_ENV: 'development', AUTH_TRUSTED_PROXIES: '10.0.0.2, 10.0.1.0/24' }).trustedProxies).toEqual([
      '10.0.0.2',
      '10.0.1.0/24',
    ]);
    for (const bad of ['proxy.internal', '10.0.0.0/33', '10.0.0.1/8/1', '::1/129'])
      expect(() => loadConfig({ NODE_ENV: 'development', AUTH_TRUSTED_PROXIES: bad })).toThrow(/AUTH_TRUSTED_PROXIES/);
  });

  it('uses the SECURITY.md abuse budgets by default and lets each be configured', () => {
    expect(loadConfig({ NODE_ENV: 'development' }).authLimits).toEqual({
      codeTtlSeconds: 600,
      codeAttempts: 5,
      resendDelaySeconds: 60,
      codesPerRecipientPerHour: 5,
      codesPerAddressPerHour: 20,
      codesPerInstancePerHour: 1000,
      requestsPerIpPerMinute: 10,
      // AUTH-004: a guest session lasts one day from its creation.
      guestSessionTtlSeconds: 86_400,
    });
    expect(loadConfig({ NODE_ENV: 'development', AUTH_CODE_ATTEMPTS: '3' }).authLimits.codeAttempts).toBe(3);
    expect(() => loadConfig({ NODE_ENV: 'development', AUTH_CODE_ATTEMPTS: '0' })).toThrow();
    expect(
      loadConfig({ NODE_ENV: 'development', AUTH_GUEST_SESSION_TTL_SECONDS: '3600' }).authLimits.guestSessionTtlSeconds,
    ).toBe(3600);
    expect(() => loadConfig({ NODE_ENV: 'development', AUTH_GUEST_SESSION_TTL_SECONDS: '-1' })).toThrow();
  });

  it('refuses development or test mode inside a production Node build', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', COOL_EVENTS_MODE: 'development' })).toThrow(/not allowed/);
    expect(() => loadConfig({ NODE_ENV: 'production', COOL_EVENTS_MODE: 'test' })).toThrow(/not allowed/);
    expect(
      loadConfig({ NODE_ENV: 'production', COOL_EVENTS_MODE: 'test', COOL_EVENTS_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD: '1' }).mode,
    ).toBe('test');
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        COOL_EVENTS_MODE: 'development',
        COOL_EVENTS_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD: '1',
      }),
    ).toThrow(/not allowed/);
  });

  it('rejects malformed values', () => {
    expect(() => loadConfig({ DATABASE_URL: 'mysql://x@y/z' })).toThrow();
    expect(() => loadConfig({ SMTP_URL: 'http://mail' })).toThrow();
    expect(() => loadConfig({ COOL_EVENTS_MODE: 'staging' })).toThrow();
  });
});
