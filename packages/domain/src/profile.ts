import { findProfile, upsertProfile, type ProfileInput, type ProfileRow } from '@cool-events/db';
import type { Actor } from './actor.ts';
import { avatarStatus } from './avatar.ts';
import { requireAccount } from './policy.ts';
import type { SystemDeps } from './system.ts';

/** Profile links may point only here (exact host, optional www.). Anything else is refused, never rewritten. */
export const SOCIAL_HOSTS = [
  'bsky.app',
  'facebook.com',
  'github.com',
  'instagram.com',
  'linkedin.com',
  'threads.net',
  'tiktok.com',
  'x.com',
  'youtube.com',
] as const;
export const LIMITS = { displayName: 64, bio: 160, links: 5, linkLength: 200 } as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
// 29 February is allowed: no year is stored.
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// Control and invisible format characters (zero-width spaces, word joiners, bidi overrides, BOM) and Hangul fillers,
// which can make a name blank or disguise it. ZWNJ and ZWJ are kept: Persian, Bengali and other scripts and emoji
// sequences need them, so they are allowed only between two visible characters.
const UNSAFE = /[\p{Cc}\u115f\u1160\u3164\uffa0]|(?![\u200c\u200d])\p{Cf}/u;
const VISIBLE = '\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}';
const STRAY_JOINER = new RegExp(`(^|[^${VISIBLE}])[\\u200c\\u200d]|[\\u200c\\u200d]($|[^${VISIBLE}])`, 'u');
const HAS_VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;
const unsafe = (s: string) => UNSAFE.test(s) || STRAY_JOINER.test(s);

/** What the form posts: strings as typed, so a refused value can be shown back unchanged. */
export interface ProfileForm {
  displayName: string;
  bio: string;
  birthdayMonth: string;
  birthdayDay: string;
  birthdayVisible: boolean;
  socialLinks: string[];
}
export type ProfileField = 'displayName' | 'bio' | 'birthday' | 'socialLinks';
export type ProfileErrors = Partial<Record<ProfileField, string>>;

const chars = (s: string) => [...s].length;

function link(raw: string): string | null {
  if (raw.length > LIMITS.linkLength) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, '');
  const allowed = (SOCIAL_HOSTS as readonly string[]).includes(host);
  // No query or fragment: those are how the allowed sites' redirect endpoints (/redirect?q=, /l.php?u=) take a target.
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !allowed || u.search || u.hash) return null;
  if (u.pathname.length < 2 || u.pathname.startsWith('//') || u.href.length > LIMITS.linkLength) return null;
  return u.href;
}

export function validateProfile(
  f: ProfileForm,
): { ok: true; value: ProfileInput } | { ok: false; errors: ProfileErrors; invalidLinks: number[] } {
  const errors: ProfileErrors = {};
  const displayName = f.displayName.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!displayName) errors.displayName = 'Enter the name you want hosts and guests to see.';
  else if (unsafe(displayName) || !HAS_VISIBLE.test(displayName))
    errors.displayName = 'Remove the hidden or control characters from your name.';
  else if (chars(displayName) > LIMITS.displayName) errors.displayName = `Use ${LIMITS.displayName} characters or fewer.`;

  const bio = f.bio.normalize('NFC').trim().replace(/\r\n?/g, '\n');
  if (bio.split('\n').some(unsafe)) errors.bio = 'Remove the hidden or control characters from your bio.';
  else if (chars(bio) > LIMITS.bio) errors.bio = `Keep your bio to ${LIMITS.bio} characters or fewer.`;

  let birthdayMonth: number | null = null;
  let birthdayDay: number | null = null;
  const [m, d] = [f.birthdayMonth.trim(), f.birthdayDay.trim()];
  if (m || d) {
    if (!m || !d) errors.birthday = 'Choose both a month and a day, or leave both empty.';
    else if (!/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d) || +m < 1 || +m > 12 || +d < 1)
      errors.birthday = 'Choose a month and a day from the lists.';
    else if (+d > DAYS_IN_MONTH[+m - 1]!) errors.birthday = `${MONTHS[+m - 1]} has only ${DAYS_IN_MONTH[+m - 1]} days.`;
    else [birthdayMonth, birthdayDay] = [+m, +d];
  }

  // Positions refer to the form's own list (empty boxes included), so the page can mark exactly the boxes at fault.
  const entries = f.socialLinks
    .map((raw, i) => ({ i, raw: raw.trim() }))
    .filter((e) => e.raw)
    .map((e) => ({ ...e, url: link(e.raw) }));
  let invalidLinks: number[] = [];
  const seen = new Set<string>();
  const repeats = entries.filter((e) => e.url !== null && (seen.has(e.url) || !seen.add(e.url)));
  if (entries.length > LIMITS.links) {
    errors.socialLinks = `Add up to ${LIMITS.links} links.`;
    invalidLinks = entries.slice(LIMITS.links).map((e) => e.i);
  } else if (entries.some((e) => e.url === null)) {
    errors.socialLinks = 'Use a full https:// link to your profile on one of the sites listed.';
    invalidLinks = entries.filter((e) => e.url === null).map((e) => e.i);
  } else if (repeats.length) {
    errors.socialLinks = 'The same link is listed twice.';
    invalidLinks = repeats.map((e) => e.i);
  }

  if (Object.keys(errors).length) return { ok: false, errors, invalidLinks };
  return {
    ok: true,
    value: {
      displayName,
      bio,
      birthdayMonth,
      birthdayDay,
      birthdayVisible: birthdayMonth !== null && f.birthdayVisible,
      // Every entry is a valid URL here: a null one set an error above.
      socialLinks: entries.map((e) => e.url!),
    },
  };
}

export interface PublicProfile {
  displayName: string;
  /** The avatar's asset id; the image route decides who may fetch it (only its owner, until guest lists exist). */
  avatar: string | null;
  bio: string;
  socialLinks: string[];
  birthday: { month: number; day: number } | null;
}

/**
 * What another person may see. Built field by field so a new column (or a contact detail) can never ride along: the
 * email address is not an input, and the birthday appears only when the owner chose to show it.
 */
export function publicProfile(p: ProfileInput & { avatarAssetId: string | null }): PublicProfile {
  return {
    displayName: p.displayName,
    avatar: p.avatarAssetId,
    bio: p.bio,
    socialLinks: p.socialLinks,
    birthday: p.birthdayVisible && p.birthdayMonth && p.birthdayDay ? { month: p.birthdayMonth, day: p.birthdayDay } : null,
  };
}

const toForm = (p: ProfileRow | null): ProfileForm => ({
  displayName: p?.displayName ?? '',
  bio: p?.bio ?? '',
  birthdayMonth: p?.birthdayMonth ? String(p.birthdayMonth) : '',
  birthdayDay: p?.birthdayDay ? String(p.birthdayDay) : '',
  birthdayVisible: p?.birthdayVisible ?? false,
  socialLinks: p?.socialLinks ?? [],
});

/**
 * The owner's own view: the form values, their (private) email, the preview others would see, and the avatar's state.
 * `avatar` is null until a profile is saved: a photo needs a profile to belong to.
 */
export async function loadProfile(deps: SystemDeps, actor: Actor) {
  const { userId, email } = requireAccount(actor, deps.mode);
  const row = await findProfile(deps.db, userId);
  return {
    form: toForm(row),
    email,
    preview: row ? publicProfile(row) : null,
    updatedAt: row?.updatedAt ?? null,
    avatar: row ? await avatarStatus(deps, userId, row.avatarAssetId) : null,
  };
}

export type SaveProfileResult =
  { status: 'saved'; preview: PublicProfile } | { status: 'invalid'; errors: ProfileErrors; invalidLinks: number[] };

export async function saveProfile(deps: SystemDeps, actor: Actor, form: ProfileForm): Promise<SaveProfileResult> {
  const { userId } = requireAccount(actor, deps.mode);
  const r = validateProfile(form);
  if (!r.ok) return { status: 'invalid', errors: r.errors, invalidLinks: r.invalidLinks };
  const row = await upsertProfile(deps.db, userId, r.value, deps.now());
  return { status: 'saved', preview: publicProfile(row) };
}
