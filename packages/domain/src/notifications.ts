import {
  findEventBySlug,
  hasActiveInvitation,
  isEventMuted,
  listMutedEvents,
  listNotificationPreferences,
  setEventMute,
  setNotificationPreferences,
} from '@cool-events/db';
import type { Actor } from './actor.ts';
import { authorize, ForbiddenError, requireAccount } from './policy.ts';
import type { SystemDeps } from './system.ts';

export const CATEGORIES = ['event', 'conversation', 'community'] as const;
export const CHANNELS = ['email', 'push'] as const;
export type Category = (typeof CATEGORIES)[number];
export type Channel = (typeof CHANNELS)[number];
export type PreferenceKey = `${Category}:${Channel}`;
export type Preferences = Record<PreferenceKey, boolean>;
/**
 * Transactional messages (sign-in codes, security notices, receipts the person asked for) follow the disclosed
 * transactional policy, not preferences (STATE_MACHINES §11): no setting and no mute can turn them off.
 */
export type MessageCategory = Category | 'transactional';

export const PREFERENCE_KEYS = CATEGORIES.flatMap((c) => CHANNELS.map((ch) => `${c}:${ch}` as PreferenceKey));
export const defaultPreferences = (): Preferences => Object.fromEntries(PREFERENCE_KEYS.map((k) => [k, true])) as Preferences;

/** The send-time rule. Pure, so every combination is table-tested; `mayNotify` feeds it the stored state. */
export function deliveryDecision(
  prefs: Preferences,
  scope: { muted: boolean },
  msg: { category: MessageCategory; channel: Channel },
): 'deliver' | 'suppressed' {
  if (msg.category === 'transactional') return 'deliver';
  if (scope.muted) return 'suppressed';
  return prefs[`${msg.category}:${msg.channel}`] ? 'deliver' : 'suppressed';
}

async function storedPreferences(deps: SystemDeps, userId: string): Promise<Preferences> {
  const prefs = defaultPreferences();
  for (const p of await listNotificationPreferences(deps.db, userId))
    prefs[`${p.category}:${p.channel}` as PreferenceKey] = p.enabled;
  return prefs;
}

/**
 * Worker-side check made when a send executes, never when it is queued, so an opt-out or mute between the two is
 * honoured (STATE_MACHINES §11). Returns the decision for one recipient, message category and channel.
 */
export async function mayNotify(
  deps: SystemDeps,
  actor: Actor,
  recipientUserId: string,
  msg: { category: MessageCategory; channel: Channel; eventId?: string },
): Promise<'deliver' | 'suppressed'> {
  authorize(actor, 'system.decideNotification', deps.mode);
  if (msg.category === 'transactional') return 'deliver';
  // An event message must say which event, or a mute could be skipped just by leaving it out.
  if (msg.category === 'event' && !msg.eventId) throw new TypeError('An event notification must name its event');
  const muted = msg.eventId ? await isEventMuted(deps.db, recipientUserId, msg.eventId) : false;
  return deliveryDecision(await storedPreferences(deps, recipientUserId), { muted }, msg);
}

export async function loadNotificationSettings(deps: SystemDeps, actor: Actor) {
  const { userId, email } = requireAccount(actor, deps.mode);
  const [preferences, muted] = await Promise.all([storedPreferences(deps, userId), listMutedEvents(deps.db, userId, email)]);
  return { preferences, muted };
}

/** Saves the whole matrix at once. An unknown key or a non-boolean value is refused, not ignored. */
export async function saveNotificationPreferences(deps: SystemDeps, actor: Actor, prefs: Preferences): Promise<Preferences> {
  const { userId } = requireAccount(actor, deps.mode);
  const keys = Object.keys(prefs);
  if (keys.length !== PREFERENCE_KEYS.length || !PREFERENCE_KEYS.every((k) => typeof prefs[k] === 'boolean'))
    throw new TypeError('Preferences must list every category and channel');
  await setNotificationPreferences(
    deps.db,
    userId,
    PREFERENCE_KEYS.map((k) => {
      const [category, channel] = k.split(':') as [Category, Channel];
      return { category, channel, enabled: prefs[k] };
    }),
    deps.now(),
  );
  return storedPreferences(deps, userId);
}

/**
 * Mutes or unmutes one event for the signed-in person. Allowed for an account or for the guest session scoped to that
 * event. Muting needs an active invitation; an unknown link is refused the same way.
 */
export async function muteEvent(deps: SystemDeps, actor: Actor, slug: string, muted: boolean): Promise<{ muted: boolean }> {
  const event = await findEventBySlug(deps.db, slug);
  if (!event || (actor.kind !== 'account' && actor.kind !== 'guest')) throw new ForbiddenError('event.mute');
  authorize(actor, 'event.mute', deps.mode, event.id);
  // Muting needs the invitation; unmuting grants nothing, so it stays possible after access ends (never stuck).
  if (muted && !(await hasActiveInvitation(deps.db, event.id, actor.email))) throw new ForbiddenError('event.mute');
  await setEventMute(deps.db, actor.userId, event.id, muted);
  return { muted };
}
