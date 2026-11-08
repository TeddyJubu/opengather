import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@cool-events/domain', '@cool-events/adapters', '@cool-events/db'],
  serverExternalPackages: ['pg', 'pg-boss', 'nodemailer', 'sharp'],
  poweredByHeader: false,
  // Baseline headers on every response (P0-GATE review R7). Script and style sources need per-request nonces for Next's
  // inline scripts; that full CSP lands with the first user-content feature, which docs/SECURITY.md requires it for.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Guest links will carry tokens in the URL; never hand them to another site.
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      // AUTH-005: a user-supplied image (re-encoded, but still user content) is sandboxed in case a browser ever ignores
      // its declared type. A later matching rule replaces the header above; a route handler's own header would not.
      {
        source: '/api/v1/me/avatar/:assetId',
        headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; sandbox; frame-ancestors 'none'" }],
      },
    ];
  },
};

export default config;
