import 'server-only';
import {
  ForbiddenError,
  INTENTS,
  listMyInvitations,
  loadInvitation,
  respondToInvitation,
  rsvpLabel,
  type Intent,
  type EventPreview,
  type InvitationView,
} from '@opengather/domain';
import { currentActor } from './auth';
import { runtime } from './runtime';

export { ForbiddenError, INTENTS, rsvpLabel, type EventPreview, type Intent, type InvitationView };

export const invitationView = async (slug: string) => loadInvitation(runtime().deps, await currentActor(), slug);
export const respond = async (slug: string, intent: Intent) =>
  respondToInvitation(runtime().deps, await currentActor(), slug, intent);
export const myInvitations = async () => listMyInvitations(runtime().deps, await currentActor());
export async function viewerKind() {
  return (await currentActor()).kind;
}
