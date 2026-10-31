// AT-FND-006: the baseline threat model covers every sensitive area before its workflow is built, and stays truthful.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const doc = readFileSync(join(root, 'docs/THREAT_MODEL.md'), 'utf8');
const testPlan = readFileSync(join(root, 'docs/TEST_PLAN.md'), 'utf8');
const features = new Map(
  (JSON.parse(readFileSync(join(root, 'tasks/features.json'), 'utf8')).features as { id: string; status: string }[]).map((f) => [
    f.id,
    f.status,
  ]),
);

const AREAS = [
  'Guest links',
  'Authentication',
  'Private venues',
  'Contact imports',
  'Media',
  'Messages',
  'Money',
  'Staff privileges',
];
const FIELDS = ['Assets', 'Entry points', 'Threats', 'Required controls', 'Owning features', 'Verification', 'Status'];

const sections = new Map(
  doc
    .split(/^## \d+\. /m)
    .slice(1)
    .map((s) => [s.slice(0, s.indexOf('\n')).trim(), s] as const),
);
const field = (section: string, name: string) => section.match(new RegExp(`^\\*\\*${name}:\\*\\* (.*)$`, 'm'))?.[1] ?? '';
const ids = (line: string) => line.match(/[A-Z]{2,4}-\d{2,3}/g) ?? [];

describe('threat model', () => {
  it('has a section for every area FND-006 enumerates', () => {
    expect([...sections.keys()]).toEqual(AREAS);
  });

  it.each(AREAS)('%s has every field, threats and controls', (area) => {
    const s = sections.get(area)!;
    for (const name of FIELDS) expect(s, `${area}: ${name}`).toMatch(new RegExp(`^\\*\\*${name}:\\*\\*`, 'm'));
    const bullets = (name: string) =>
      s
        .split(`**${name}:**`)[1]!
        .split('\n\n')[0]!
        .split('\n')
        .filter((l) => l.startsWith('- '));
    expect(bullets('Threats').length).toBeGreaterThanOrEqual(3);
    expect(bullets('Required controls').length).toBeGreaterThanOrEqual(3);
  });

  it.each(AREAS)('%s names only real features and real named test scenarios', (area) => {
    const s = sections.get(area)!;
    const owning = ids(field(s, 'Owning features'));
    expect(owning.length).toBeGreaterThan(0);
    for (const id of owning) expect(features.has(id), `${area}: unknown feature ${id}`).toBe(true);
    const tests = ids(field(s, 'Verification'));
    expect(tests.length).toBeGreaterThan(0);
    for (const id of tests) expect(testPlan, `${area}: unknown test ${id}`).toContain(`| ${id} |`);
  });

  it.each(AREAS)('%s status is updated once any owning feature leaves planned', (area) => {
    const s = sections.get(area)!;
    const started = ids(field(s, 'Owning features')).filter((id) => features.get(id) !== 'planned');
    if (started.length) expect(field(s, 'Status'), `${area}: ${started.join(', ')} started`).not.toMatch(/^planned\b/);
  });
});
