import localFont from 'next/font/local';

// Self-hosted OFL-1.1 variable fonts from npm (docs/ASSETS.md). Latin subset only; other scripts, including Bengali,
// use the system fallbacks in globals.css.
export const sans = localFont({
  src: '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--og-font-sans',
  display: 'swap',
});

export const display = localFont({
  src: '../node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--og-font-display',
  display: 'swap',
});
