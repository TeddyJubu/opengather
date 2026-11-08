import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { unlessForbidden } from '@/server/guard';
import { hostEvent } from '@/server/hosting';
import { viewerKind } from '@/server/invitations';

/** Hosting needs an account; anyone else signs in first and comes back here. */
export async function requireHost(path: string) {
  if ((await viewerKind()) !== 'account') redirect(`/sign-in?next=${encodeURIComponent(path)}`);
}

/** The host's view of their event. Someone else's event and a missing one look the same: a 404. */
export async function requireHostEvent(slug: string, path: string) {
  await requireHost(path);
  return (await unlessForbidden(hostEvent(slug))) ?? notFound();
}
