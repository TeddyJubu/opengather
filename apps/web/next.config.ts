import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@opengather/domain', '@opengather/adapters', '@opengather/db'],
  serverExternalPackages: ['pg', 'pg-boss', 'nodemailer'],
  poweredByHeader: false,
};

export default config;
