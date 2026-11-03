import 'server-only';
import {
  cancelEvent,
  createEvent,
  EVENT_LIMITS,
  ForbiddenError,
  listHostedEvents,
  loadHostEvent,
  previewInvitations,
  publishEvent,
  removeGuest,
  sendInvitations,
  updateEvent,
  VISIBILITIES,
  type Ambiguity,
  type EventField,
  type EventInput,
  type InviteResult,
  type PublishResult,
  type SaveResult,
} from '@opengather/domain';
import { currentActor } from './auth';
import { runtime } from './runtime';

export { EVENT_LIMITS, ForbiddenError, VISIBILITIES };
export type { Ambiguity, EventField, EventInput, InviteResult, PublishResult, SaveResult };

const deps = () => runtime().deps;

export const myHostedEvents = async () => listHostedEvents(deps(), await currentActor());
export const hostEvent = async (slug: string) => loadHostEvent(deps(), await currentActor(), slug);
export const newEvent = async (input: EventInput) => createEvent(deps(), await currentActor(), input);
export const editEvent = async (slug: string, input: EventInput, version: number, confirmed: boolean) =>
  updateEvent(deps(), await currentActor(), slug, input, version, confirmed);
export const publish = async (slug: string) => publishEvent(deps(), await currentActor(), slug);
export const cancel = async (slug: string) => cancelEvent(deps(), await currentActor(), slug);
export const previewInvites = async (slug: string, raw: string) => previewInvitations(deps(), await currentActor(), slug, raw);
export const invite = async (slug: string, emails: string[]) => sendInvitations(deps(), await currentActor(), slug, emails);
export const removeFromEvent = async (slug: string, email: string) => removeGuest(deps(), await currentActor(), slug, email);
export const publicUrl = () => runtime().config.publicUrl;
