import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { diagnosticsVisible } from '@/server/system';
import { Button, Skeleton } from '@/ui/primitives';
import { FormPattern } from './form-pattern';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Design system', robots: { index: false } };

// Literal class names so Tailwind generates them.
const SWATCHES = [
  ['canvas', 'bg-canvas', 'Page background'],
  ['surface', 'bg-surface', 'Cards, inputs, bars'],
  ['surface-sunken', 'bg-surface-sunken', 'Skeletons, hover fills'],
  ['text', 'bg-text', 'Body text'],
  ['text-muted', 'bg-text-muted', 'Secondary text'],
  ['border', 'bg-border', 'Dividers (decorative)'],
  ['border-strong', 'bg-border-strong', 'Control boundaries'],
  ['primary', 'bg-primary', 'Primary actions, links'],
  ['accent', 'bg-accent', 'Decoration only, never small text'],
  ['danger', 'bg-danger', 'Errors'],
  ['success', 'bg-success', 'Confirmed states'],
  ['focus', 'bg-focus', 'Focus rings'],
] as const;

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-10">
    <h2 className="mb-3 text-xl font-semibold">{title}</h2>
    {children}
  </section>
);

export default async function DesignPage() {
  if (!(await diagnosticsVisible())) notFound();
  return (
    <>
      <h1 className="text-3xl font-semibold">Design system</h1>
      <p className="mt-2 text-text-muted">
        Foundation tokens and primitives for feature screens. Visible outside production only. The navigation is a bottom bar
        below 768 px and sits in the header above it.
      </p>

      <Section title="Color tokens">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {SWATCHES.map(([name, swatch, role]) => (
            <li key={name} className="rounded-md border border-border bg-surface p-3">
              <div className={`h-10 rounded-sm border border-border ${swatch}`} aria-hidden="true" />
              <p className="mt-2 font-mono text-sm">{name}</p>
              <p className="text-sm text-text-muted">{role}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Typography">
        <p className="font-display text-4xl leading-tight font-semibold">Invitation display heading</p>
        <p className="mt-3 text-2xl font-semibold">Screen heading</p>
        <p className="mt-3 text-lg">Lead paragraph for an invitation description.</p>
        <p className="mt-3">Body text at 16 px, the minimum for reading on a phone.</p>
        <p className="mt-3 text-sm text-text-muted">Muted supporting text.</p>
        <p className="mt-3 font-display text-2xl font-semibold" lang="bn">
          বিজয় দিবসের নৈশভোজ
        </p>
        <p className="mt-3">
          Long content wraps instead of overflowing:
          https://events.example.com/e/a-very-long-shared-invitation-link-that-would-otherwise-push-the-page-sideways
        </p>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-3">
          <Button>Primary action</Button>
          <Button variant="secondary">Secondary action</Button>
          <Button disabled>Unavailable</Button>
          <Button variant="secondary" asChild>
            <a href="#main">Link styled as a button</a>
          </Button>
        </div>
      </Section>

      <Section title="Form errors">
        <p className="mb-4 text-text-muted">Submit empty to see the error summary and field errors.</p>
        <FormPattern />
      </Section>

      <Section title="Skeleton">
        <div
          data-testid="skeleton-specimen"
          aria-busy="true"
          className="grid gap-2 rounded-md border border-border bg-surface p-4"
        >
          <p className="text-sm text-text-muted">Loading example (static).</p>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      </Section>
    </>
  );
}
