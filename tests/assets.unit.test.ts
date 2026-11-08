// AT-FND-008: placeholder name in one place, a license record for every asset class and shipped asset, no Partiful branding.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const manifest = read('docs/ASSETS.md');
const web = JSON.parse(read('apps/web/package.json')) as { dependencies: Record<string, string> };

const SKIP = new Set(['node_modules', '.next', 'artifacts']);
function walk(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((d) => {
    if (SKIP.has(d.name)) return [];
    const p = `${dir}/${d.name}`;
    return d.isDirectory() ? walk(p) : [p];
  });
}
const SHIPPED = ['apps', 'packages'];
const sourceFiles = SHIPPED.flatMap(walk).filter((p) => /\.(tsx?|css|mjs|json|md)$/.test(p));
const TEST_FILE = /\.(unit|int)\.test\.ts$|\.(e2e|a11y)\.ts$/;
const MEDIA = /\.(woff2?|ttf|otf|png|jpe?g|gif|webp|avif|svg|ico|mp3|mp4|webm|lottie)$/i;
const unlisted = (files: string[], doc: string) => files.filter((f) => !doc.includes(`\`${f}\``));

describe('asset license record (docs/ASSETS.md)', () => {
  it.each(['Code', 'Icons', 'Fonts', 'Demo media', 'Themes'])('has a section for %s', (section) => {
    expect(manifest).toMatch(new RegExp(`^## ${section}$`, 'm'));
  });

  it('lists every font package at its pinned version with the license the installed package declares', () => {
    const fonts = Object.entries(web.dependencies).filter(([name]) => name.startsWith('@fontsource'));
    expect(fonts.length).toBeGreaterThan(0);
    for (const [name, version] of fonts) {
      const installed = JSON.parse(read(`apps/web/node_modules/${name}/package.json`)) as { license: string; version: string };
      expect([installed.version, installed.license]).toEqual([version, 'OFL-1.1']);
      expect(manifest).toContain(`| \`${name}\` | ${version} | OFL-1.1 |`);
    }
  });

  it('lists every committed media file, and the check catches one that is missing', () => {
    expect(
      unlisted(
        SHIPPED.flatMap(walk).filter((p) => MEDIA.test(p)),
        manifest,
      ),
    ).toEqual([]);
    expect(unlisted(['apps/web/public/stolen-poster.png'], manifest)).toEqual(['apps/web/public/stolen-poster.png']);
  });

  it('applies no code license file while the license is an owner decision', () => {
    // Remove this test in the change that applies the owner's chosen license.
    const licenseFiles = readdirSync(root).filter((f) => /^(LICENSE|LICENCE|COPYING)/i.test(f));
    expect(licenseFiles).toEqual([]);
    expect(manifest).toMatch(/owner decision/i);
  });
});

describe('original identity', () => {
  it('ships no Partiful name, asset or domain in application code', () => {
    const hits = sourceFiles.filter((p) => /partiful/i.test(read(p)));
    expect(hits).toEqual([]);
  });

  it('spells the placeholder product name in exactly one module', () => {
    const literal = sourceFiles.filter((p) => !TEST_FILE.test(p) && read(p).includes('Cool Events'));
    expect(literal).toEqual(['packages/domain/src/brand.ts']);
    expect(read('packages/domain/src/brand.ts')).toMatch(/working name/i);
  });

  it('serves no fonts from a third-party host', () => {
    const css = sourceFiles.filter((p) => /\.(css|tsx?|mjs)$/.test(p));
    expect(css).toContain('apps/web/app/fonts.ts');
    for (const p of css) expect(read(p), p).not.toMatch(/fonts\.(googleapis|gstatic)\.com|use\.typekit|next\/font\/google/);
  });
});
