'use server';

import {
  endOtherSessions,
  endSession,
  ForbiddenError,
  setMute,
  updateNotificationPreferences,
  updateProfile,
  type Preferences,
  type ProfileForm,
  type SaveProfileResult,
} from '@/server/settings';

type Failure = { status: 'denied' | 'error' };

// A server action is a public POST endpoint: its arguments are checked here, whatever the TypeScript types claim.
const isString = (v: unknown): v is string => typeof v === 'string';

async function guarded<T>(label: string, fn: () => Promise<T>): Promise<T | Failure> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ForbiddenError) return { status: 'denied' };
    // Only the error class and code: a driver error can quote private values in its message.
    console.error(
      `[settings] ${label} failed`,
      err instanceof Error ? err.name : 'unknown',
      (err as { code?: unknown }).code ?? '',
    );
    return { status: 'error' };
  }
}

export type SaveProfileState = SaveProfileResult | Failure;

export async function saveProfileAction(form: ProfileForm): Promise<SaveProfileState> {
  const f = form as Partial<Record<keyof ProfileForm, unknown>> | null;
  if (
    !f ||
    ![f.displayName, f.bio, f.birthdayMonth, f.birthdayDay].every(isString) ||
    typeof f.birthdayVisible !== 'boolean' ||
    !Array.isArray(f.socialLinks) ||
    f.socialLinks.length > 20 ||
    !f.socialLinks.every(isString)
  )
    return { status: 'error' };
  return guarded('profile save', () => updateProfile(form));
}

export type SessionActionState = { status: 'revoked' | 'not_found' } | Failure;

export async function revokeSessionAction(id: string): Promise<SessionActionState> {
  if (!isString(id) || id.length > 200) return { status: 'error' };
  return guarded('session revoke', async () => ({ status: await endSession(id) }));
}

export type SignOutEverywhereState = { status: 'others_ended'; count: number } | Failure;

export async function revokeOtherSessionsAction(): Promise<SignOutEverywhereState> {
  return guarded('sign out everywhere', async () => ({ status: 'others_ended' as const, count: await endOtherSessions() }));
}

export type PreferencesState = { status: 'saved'; preferences: Preferences } | Failure;

export async function savePreferencesAction(prefs: Preferences): Promise<PreferencesState> {
  if (!prefs || typeof prefs !== 'object') return { status: 'error' };
  return guarded('preferences save', async () => {
    try {
      return { status: 'saved' as const, preferences: await updateNotificationPreferences(prefs) };
    } catch (err) {
      if (err instanceof TypeError) return { status: 'error' as const };
      throw err;
    }
  });
}

export type MuteState = { status: 'saved'; muted: boolean } | Failure;

export async function setMuteAction(slug: string, muted: boolean): Promise<MuteState> {
  if (!isString(slug) || typeof muted !== 'boolean') return { status: 'error' };
  return guarded('event mute', async () => ({ status: 'saved' as const, ...(await setMute(slug, muted)) }));
}
