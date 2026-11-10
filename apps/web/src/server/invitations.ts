import 'server-only';
import {
  ForbiddenError,
  INTENTS,
  listMyInvitations,
  loadInvitation,
  participationPhase,
  respondToInvitation,
  rsvpLabel,
  type Intent,
  type EventPreview,
  type ParticipationPhase,
} from '@cool-events/domain';
import { currentActor } from './auth';
import { runtime } from './runtime';

export { ForbiddenError, INTENTS, participationPhase, rsvpLabel, type EventPreview, type Intent, type ParticipationPhase };

export const invitationView = async (slug: string) => loadInvitation(runtime().deps, await currentActor(), slug);
export const respond = async (slug: string, intent: Intent) =>
  respondToInvitation(runtime().deps, await currentActor(), slug, intent);
export const myInvitations = async () => listMyInvitations(runtime().deps, await currentActor());
export async function viewerKind() {
  return (await currentActor()).kind;
}
