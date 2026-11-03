// AT-FND-009: semantic tokens exist in light and dark, and the pairs components rely on meet WCAG 2.2 AA contrast.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../apps/web/app/globals.css'), 'utf8');

// Each token is declared once as light-dark(light, dark); the page's color-scheme picks the value.
const pairs = [...css.matchAll(/--og-([\w-]+):\s*light-dark\((#[0-9a-fA-F]{6}),\s*(#[0-9a-fA-F]{6})\)\s*;/g)];
const light = Object.fromEntries(pairs.map((m) => [m[1]!, m[2]!.toUpperCase()]));
const dark = Object.fromEntries(pairs.map((m) => [m[1]!, m[3]!.toUpperCase()]));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const SEMANTIC = [
  'canvas',
  'surface',
  'surface-sunken',
  'text',
  'text-muted',
  'border',
  'border-strong',
  'primary',
  'primary-hover',
  'on-primary',
  'accent',
  'danger',
  'success',
  'focus',
];
// [foreground, background, minimum]: 4.5 for text (1.4.3), 3 for focus rings and control boundaries (1.4.11, 2.4.13).
const PAIRS: [string, string, number][] = [
  ...['canvas', 'surface'].flatMap((bg): [string, string, number][] => [
    ['text', bg, 4.5],
    ['text-muted', bg, 4.5],
    ['primary', bg, 4.5],
    ['danger', bg, 4.5],
    ['success', bg, 4.5],
    ['focus', bg, 3],
    ['border-strong', bg, 3],
  ]),
  ['text', 'surface-sunken', 4.5],
  ['on-primary', 'primary', 4.5],
  ['on-primary', 'primary-hover', 4.5],
];

describe('semantic color tokens', () => {
  it('defines the same semantic set for light and dark', () => {
    expect(Object.keys(light).sort()).toEqual([...SEMANTIC].sort());
    expect(Object.keys(dark).sort()).toEqual([...SEMANTIC].sort());
  });

  it('uses the baseline palette from docs/DESIGN_SPEC.md in light mode', () => {
    expect(light).toMatchObject({ canvas: '#FAF8F3', text: '#202224', primary: '#245B49', accent: '#E98168' });
  });

  for (const [scheme, palette] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    it.each(PAIRS)(`${scheme}: %s on %s is at least %s:1`, (fg, bg, min) => {
      expect(contrast(palette[fg]!, palette[bg]!)).toBeGreaterThanOrEqual(min);
    });
  }

  it('measures contrast correctly (black on white is 21:1, a failing pair fails)', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#E98168', '#FAF8F3')).toBeLessThan(4.5);
  });

  it('lets a saved theme, contrast and motion choice override the device (AUTH-010)', () => {
    expect(css).toContain(`:root[data-theme='dark'] {\n  color-scheme: dark;`);
    expect(css).toContain(`:root[data-theme='light'] {\n  color-scheme: light;`);
    expect(css).toMatch(/:root:not\(\[data-contrast='standard'\]\)/);
    expect(css).toMatch(/:root\[data-contrast='more'\] \{\s*--og-text-muted: var\(--og-text\);/);
    expect(css).toMatch(/:root:not\(\[data-motion='allow'\]\)/);
    expect(css).toMatch(/:root\[data-motion='reduce'\] :is/);
  });

  it('exposes tokens to Tailwind only through semantic names', () => {
    for (const name of SEMANTIC) expect(css).toContain(`--color-${name}: var(--og-${name});`);
  });
});
