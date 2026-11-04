import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ForbiddenError, hostEvent } from '@/server/hosting';
import { EventForm } from '../../event-form';
import { requireHost } from '../../require-account';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Edit event', robots: { index: false } };

export default async function EditEventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requireHost(`/host/${slug}/edit`);
  const view = await hostEvent(slug).catch((err: unknown) => {
    if (err instanceof ForbiddenError) notFound();
    throw err;
  });
  if (view.event.status === 'canceled')
    return (
      <>
        <h1 className="text-3xl font-semibold">This event was canceled</h1>
        <p className="mt-4">
          A canceled event cannot be edited. <Link href={`/host/${slug}`}>Back to the event</Link>.
        </p>
      </>
    );
  return (
    <>
      <p className="text-sm">
        <Link href={`/host/${slug}`}>← {view.event.title}</Link>
      </p>
      <h1 className="mt-2 mb-6 text-3xl font-semibold">Edit event</h1>
      <EventForm
        mode="edit"
        slug={slug}
        initial={view.input}
        version={view.event.version}
        isDraft={view.event.status === 'draft'}
      />
    </>
  );
}
