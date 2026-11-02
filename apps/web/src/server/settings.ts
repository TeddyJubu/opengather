import 'server-only';
import {
  ForbiddenError,
  LIMITS,
  SOCIAL_HOSTS,
  listSessions,
  loadNotificationSettings,
  loadProfile,
  muteEvent,
  revokeOtherSessions,
  revokeSession,
  saveNotificationPreferences,
  saveProfile,
  type Preferences,
  type ProfileErrors,
  type ProfileField,
  type ProfileForm,
  type PublicProfile,
  type SaveProfileResult,
} from '@opengather/domain';
import { currentSession } from './auth';
import { runtime } from './runtime';

// Every call re-reads the session and goes through the domain's own authorization: these are the entry points.
export {
  ForbiddenError,
  type Preferences,
  type ProfileErrors,
  type ProfileField,
  type ProfileForm,
  type PublicProfile,
  type SaveProfileResult,
};
/** The profile limits and link hosts, passed to the editor as props (the browser never imports the domain). */
export const profileRules = { limits: LIMITS, hosts: [...SOCIAL_HOSTS] };
export type ProfileRules = typeof profileRules;

export const mySessions = async () => {
  const { actor, sessionId } = await currentSession();
  return listSessions(runtime().deps, actor, sessionId);
};
export const endSession = async (id: string) => revokeSession(runtime().deps, (await currentSession()).actor, id);
export async function endOtherSessions() {
  const { actor, sessionId } = await currentSession();
  if (!sessionId) throw new ForbiddenError('account.settings');
  return revokeOtherSessions(runtime().deps, actor, sessionId);
}
export const myProfile = async () => loadProfile(runtime().deps, (await currentSession()).actor);
export const updateProfile = async (form: ProfileForm) => saveProfile(runtime().deps, (await currentSession()).actor, form);
export const myNotificationSettings = async () => loadNotificationSettings(runtime().deps, (await currentSession()).actor);
export const updateNotificationPreferences = async (prefs: Preferences) =>
  saveNotificationPreferences(runtime().deps, (await currentSession()).actor, prefs);
export const setMute = async (slug: string, muted: boolean) =>
  muteEvent(runtime().deps, (await currentSession()).actor, slug, muted);
