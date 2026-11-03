import 'server-only';
import { redirect } from 'next/navigation';
import { viewerKind } from '@/server/invitations';

/** Hosting needs an account; anyone else signs in first and comes back here. */
export async function requireHost(path: string) {
  if ((await viewerKind()) !== 'account') redirect(`/sign-in?next=${encodeURIComponent(path)}`);
}
