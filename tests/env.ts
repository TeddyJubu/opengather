// Loopback endpoints from infra/compose.yaml. Tests use their own disposable databases.
export const TEST_DATABASE_URL = 'postgres://opengather:opengather@127.0.0.1:55432/opengather_test';
export const E2E_DATABASE_URL = 'postgres://opengather:opengather@127.0.0.1:55432/opengather_e2e';
export const SMTP_URL = 'smtp://127.0.0.1:51025';
export const MAILPIT_URL = 'http://127.0.0.1:58025';
