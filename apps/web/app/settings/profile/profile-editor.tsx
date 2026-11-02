'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { ProfileErrors, ProfileField, ProfileForm, ProfileRules, PublicProfile } from '@/server/settings';
import { ErrorSummary } from '@/ui/error-summary';
import { Button, TextField } from '@/ui/primitives';
import { saveProfileAction } from '../actions';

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
const FIELD_ID: Record<ProfileField, string> = {
  displayName: 'profile-name',
  bio: 'profile-bio',
  birthday: 'profile-birthday-month',
  socialLinks: 'profile-link-0',
};
const FIELD_CLASS =
  'min-h-11 w-full rounded-sm border border-border-strong bg-surface px-3 text-text aria-invalid:border-2 aria-invalid:border-danger';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-semibold text-danger">
      <span className="sr-only">Error: </span>
      {message}
    </p>
  );
}

function Preview({ p }: { p: PublicProfile | null }) {
  if (!p)
    return (
      <p className="mt-2 text-text-muted">You have not saved a profile yet, so others see only your name from each invitation.</p>
    );
  return (
    <div className="mt-3 rounded-md border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        {p.avatar && (
          // eslint-disable-next-line @next/next/no-img-element -- a private, per-owner image: never through the optimiser
          <img
            src={`/api/v1/me/avatar/${p.avatar}`}
            alt=""
            width={48}
            height={48}
            className="size-12 rounded-full object-cover"
          />
        )}
        <p className="text-lg font-semibold break-words">{p.displayName}</p>
      </div>
      {p.bio && <p className="mt-1 whitespace-pre-line break-words">{p.bio}</p>}
      {p.birthday && (
        <p className="mt-1 text-text-muted">
          Birthday: {MONTHS[p.birthday.month - 1]} {p.birthday.day}
        </p>
      )}
      {p.socialLinks.length > 0 && (
        <ul className="mt-2 grid gap-1">
          {p.socialLinks.map((l) => (
            <li key={l} className="break-all">
              <a href={l} rel="nofollow noopener noreferrer ugc" target="_blank">
                {l.replace(/^https:\/\/(www\.)?/, '')}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ProfileEditor({
  initial,
  initialPreview,
  rules: { limits: LIMITS, hosts },
}: {
  initial: ProfileForm;
  initialPreview: PublicProfile | null;
  rules: ProfileRules;
}) {
  const router = useRouter();
  const [f, setF] = useState<ProfileForm>({
    ...initial,
    socialLinks: [...initial.socialLinks, '', '', '', '', ''].slice(0, LIMITS.links),
  });
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [invalidLinks, setInvalidLinks] = useState<number[]>([]);
  const [preview, setPreview] = useState(initialPreview);
  const [pending, setPending] = useState(false);
  const [submits, setSubmits] = useState(0);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const set = <K extends keyof ProfileForm>(k: K, v: ProfileForm[K]) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setSubmits((n) => n + 1);
    if (!navigator.onLine)
      return setMessage({
        tone: 'error',
        text: 'You appear to be offline, so your profile was not saved. Your changes are still here; try again once you are back online.',
      });
    setPending(true);
    setMessage(null);
    const r = await saveProfileAction(f).catch(() => ({ status: 'unreachable' as const }));
    setPending(false);
    if (r.status === 'saved') {
      setErrors({});
      setInvalidLinks([]);
      setPreview(r.preview);
      setMessage({ tone: 'ok', text: 'Profile saved.' });
      // The photo section is server-rendered and needs a saved profile: refresh it, so a first save enables it.
      router.refresh();
    } else if (r.status === 'invalid') {
      setErrors(r.errors);
      setInvalidLinks(r.invalidLinks);
    } else
      setMessage({
        tone: 'error',
        text:
          r.status === 'denied'
            ? 'Your session has ended, so your profile was not saved. Sign in again; your changes are still here until you leave this page.'
            : r.status === 'error'
              ? 'Your profile could not be saved. Your changes are still here; try again.'
              : 'We could not reach the server, so your profile was not saved. Your changes are still here; try again.',
      });
  }

  // A link error points at the first box at fault, not at the first box.
  const fieldId = (k: ProfileField) => (k === 'socialLinks' ? `profile-link-${invalidLinks[0] ?? 0}` : FIELD_ID[k]);
  const summary = (Object.keys(errors) as ProfileField[]).map((k) => ({ fieldId: fieldId(k), message: errors[k]! }));
  const days = Array.from({ length: 31 }, (_, i) => String(i + 1));

  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-6" aria-busy={pending}>
        <ErrorSummary errors={summary} focusKey={submits} />
        <TextField
          id="profile-name"
          label="Display name"
          hint={`Up to ${LIMITS.displayName} characters, in any language.`}
          autoComplete="name"
          value={f.displayName}
          error={errors.displayName}
          onChange={(e) => set('displayName', e.target.value)}
        />

        <div className="grid gap-1.5">
          <label htmlFor="profile-bio" className="font-semibold">
            Short bio <span className="font-normal text-text-muted">(optional)</span>
          </label>
          <p id="profile-bio-hint" className="text-sm text-text-muted">
            Up to {LIMITS.bio} characters. Plain text only.
          </p>
          <FieldError id="profile-bio-error" message={errors.bio} />
          <textarea
            id="profile-bio"
            rows={3}
            value={f.bio}
            aria-invalid={errors.bio ? true : undefined}
            aria-describedby={`profile-bio-hint${errors.bio ? ' profile-bio-error' : ''}`}
            onChange={(e) => set('bio', e.target.value)}
            className={`${FIELD_CLASS} py-2`}
          />
        </div>

        <fieldset className="grid gap-3">
          <legend className="font-semibold">
            Birthday <span className="font-normal text-text-muted">(optional)</span>
          </legend>
          <p id="profile-birthday-hint" className="text-sm text-text-muted">
            Month and day only. We never ask for the year.
          </p>
          <FieldError id="profile-birthday-error" message={errors.birthday} />
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="profile-birthday-month">Month</label>
              <select
                id="profile-birthday-month"
                value={f.birthdayMonth}
                aria-invalid={errors.birthday ? true : undefined}
                aria-describedby={`profile-birthday-hint${errors.birthday ? ' profile-birthday-error' : ''}`}
                onChange={(e) => set('birthdayMonth', e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="">Not set</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1)}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="profile-birthday-day">Day</label>
              <select
                id="profile-birthday-day"
                value={f.birthdayDay}
                aria-invalid={errors.birthday ? true : undefined}
                aria-describedby={errors.birthday ? 'profile-birthday-error' : undefined}
                onChange={(e) => set('birthdayDay', e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="">Not set</option>
                {days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={f.birthdayVisible}
              onChange={(e) => set('birthdayVisible', e.target.checked)}
            />
            Show my birthday on my profile
          </label>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="font-semibold">
            Links <span className="font-normal text-text-muted">(optional)</span>
          </legend>
          <p id="profile-links-hint" className="text-sm text-text-muted">
            Up to {LIMITS.links} https:// links to your profiles on {hosts.join(', ')}.
          </p>
          <FieldError id="profile-links-error" message={errors.socialLinks} />
          {f.socialLinks.map((link, i) => (
            <div key={i} className="grid gap-1.5">
              <label htmlFor={`profile-link-${i}`}>Link {i + 1}</label>
              <input
                id={`profile-link-${i}`}
                type="url"
                inputMode="url"
                autoComplete="url"
                value={link}
                aria-invalid={invalidLinks.includes(i) ? true : undefined}
                aria-describedby={`profile-links-hint${invalidLinks.includes(i) ? ' profile-links-error' : ''}`}
                onChange={(e) =>
                  set(
                    'socialLinks',
                    f.socialLinks.map((l, j) => (j === i ? e.target.value : l)),
                  )
                }
                className={FIELD_CLASS}
              />
            </div>
          ))}
        </fieldset>

        <div>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save profile'}
          </Button>
          <p role="status" className={`mt-2 min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
            {message?.text}
          </p>
        </div>
      </form>

      <section className="mt-8" aria-labelledby="preview-heading">
        <h2 id="preview-heading" className="text-xl font-semibold">
          How others see you
        </h2>
        {/* The photo is changed by the avatar form and the worker, so it comes from the refreshed props. */}
        <Preview p={preview && { ...preview, avatar: initialPreview?.avatar ?? null }} />
      </section>
    </>
  );
}
