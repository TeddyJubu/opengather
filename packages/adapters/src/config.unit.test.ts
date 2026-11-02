import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('runs a clean checkout with loopback defaults and no credentials', () => {
    const c = loadConfig({ NODE_ENV: 'development' });
    expect(c.mode).toBe('development');
    expect(c.databaseUrl).toBe('postgres://opengather:opengather@127.0.0.1:55432/opengather');
    expect(c.smtpUrl).toBe('smtp://127.0.0.1:51025');
    expect(c.mailCaptureUiUrl).toBe('http://127.0.0.1:58025');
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
      OPENGATHER_MODE: 'production',
      DATABASE_URL: 'postgres://app:secret@db:5432/opengather',
      SMTP_URL: 'smtps://mailer:secret@smtp.example.org:465',
      MAIL_FROM: 'Events <events@example.org>',
      MAIL_DIAGNOSTIC_TO: 'ops@example.org',
      MAIL_CAPTURE_UI_URL: 'http://127.0.0.1:58025',
    });
    expect(c.mode).toBe('production');
    expect(c.mailCaptureUiUrl).toBeNull();
  });

  it('refuses development or test mode inside a production Node build', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', OPENGATHER_MODE: 'development' })).toThrow(/not allowed/);
    expect(() => loadConfig({ NODE_ENV: 'production', OPENGATHER_MODE: 'test' })).toThrow(/not allowed/);
    expect(
      loadConfig({ NODE_ENV: 'production', OPENGATHER_MODE: 'test', OPENGATHER_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD: '1' }).mode,
    ).toBe('test');
    expect(() =>
      loadConfig({ NODE_ENV: 'production', OPENGATHER_MODE: 'development', OPENGATHER_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD: '1' }),
    ).toThrow(/not allowed/);
  });

  it('rejects malformed values', () => {
    expect(() => loadConfig({ DATABASE_URL: 'mysql://x@y/z' })).toThrow();
    expect(() => loadConfig({ SMTP_URL: 'http://mail' })).toThrow();
    expect(() => loadConfig({ OPENGATHER_MODE: 'staging' })).toThrow();
  });
});
