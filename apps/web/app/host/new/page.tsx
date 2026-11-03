import type { Metadata } from 'next';
import { ClientOnlyEventForm } from '../event-form';
import { requireHost } from '../require-account';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Create an event', robots: { index: false } };

export default async function NewEventPage() {
  await requireHost('/host/new');
  return (
    <>
      <h1 className="text-3xl font-semibold">Create an event</h1>
      <p className="mt-4 mb-6 text-text-muted">
        This saves a draft that only you can see. Nobody is invited or told anything until you publish and invite them.
      </p>
      <ClientOnlyEventForm mode="create" />
    </>
  );
}
