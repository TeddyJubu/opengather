'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import type { Ambiguity, EventField, EventInput } from '@/server/hosting';
import { ErrorSummary } from '@/ui/error-summary';
import { Button, TextField } from '@/ui/primitives';
import { DENIED, OFFLINE, UNREACHABLE, unreachable, type Message } from '../settings/form-messages';
import { createEventAction, saveEventAction, type SaveState } from './actions';

const FIELD =
  'min-h-11 w-full rounded-sm border border-border-strong bg-surface px-3 text-text aria-invalid:border-2 aria-invalid:border-danger';
const ID: Record<EventField, string> = {
  title: 'event-title',
  description: 'event-description',
  start: 'event-start-date',
  end: 'event-end-date',
  timeZone: 'event-zone',
  locationArea: 'event-area',
  venue: 'event-venue',
  capacity: 'event-capacity',
  visibility: 'event-visibility-unlisted',
};

const VISIBILITY = [
  {
    value: 'unlisted',
    label: 'Anyone with the link',
    hint: 'Anyone who has the link can see the event and respond, including people it is forwarded to. It is never listed or searchable.',
  },
  {
    value: 'invite_only',
    label: 'Only people I invite',
    hint: 'Only the email addresses you invite can open it, after confirming their address.',
  },
  {
    value: 'public',
    label: 'Public',
    hint: 'Like “anyone with the link”, and it may be listed publicly once discovery exists. The exact address still stays private.',
  },
] as const;

function Hint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="text-sm text-text-muted">
      {children}
    </p>
  );
}

function ErrorLine({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-semibold text-danger">
      <span className="sr-only">Error: </span>
      {message}
    </p>
  );
}

// Hour and minute, not timeStyle: Intl throws when timeStyle is combined with timeZoneName. The offset is what tells
// the two occurrences of a repeated hour apart ("1:30 AM GMT-4" and "1:30 AM GMT-5").
const instant = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'shortOffset' }).format(d);

const noop = () => () => {};

/** The create form needs the browser's time zone, which the server cannot know: render it in the browser only. */
export function ClientOnlyEventForm(props: Parameters<typeof EventForm>[0]) {
  const ready = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  return ready ? <EventForm {...props} /> : <p role="status">Loading the form…</p>;
}

export function EventForm({
  mode,
  slug,
  initial,
  version: initialVersion = 1,
  isDraft = true,
}: {
  mode: 'create' | 'edit';
  slug?: string;
  initial?: EventInput;
  version?: number;
  isDraft?: boolean;
}) {
  const router = useRouter();
  const zones = useMemo(() => Intl.supportedValuesOf('timeZone'), []);
  const [f, setF] = useState<EventInput>(
    initial ?? {
      title: '',
      description: '',
      tbd: false,
      startDate: '',
      startTime: '',
      startChoice: '',
      endDate: '',
      endTime: '',
      endChoice: '',
      // A new event starts in the host's own zone (the form renders in the browser only, so this is the browser's).
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      locationArea: '',
      venue: '',
      capacity: '',
      visibility: 'unlisted',
    },
  );
  const [version, setVersion] = useState(initialVersion);
  const [errors, setErrors] = useState<Partial<Record<EventField, string>>>({});
  const [ambiguous, setAmbiguous] = useState<Ambiguity[]>([]);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [attempt, setAttempt] = useState(0);
  const dirty = useRef(false);

  const set = <K extends keyof EventInput>(k: K, value: EventInput[K]) => {
    dirty.current = true;
    // A choice between two occurrences belongs to one wall time in one zone; changing either asks again.
    const resetStart = k === 'startDate' || k === 'startTime' || k === 'timeZone' || k === 'tbd';
    const resetEnd = k === 'endDate' || k === 'endTime' || k === 'timeZone' || k === 'tbd';
    setF((v) => ({ ...v, [k]: value, ...(resetStart && { startChoice: '' }), ...(resetEnd && { endChoice: '' }) }));
  };

  async function save(confirmed: boolean, quiet = false) {
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    dirty.current = false;
    const r: SaveState | { status: 'unreachable' } =
      mode === 'create'
        ? await createEventAction(f).catch(unreachable)
        : await saveEventAction(slug!, f, version, confirmed).catch(unreachable);
    setPending(false);
    if (!quiet) setAttempt((n) => n + 1);
    setConfirm(null);
    if (r.status === 'saved') {
      setErrors({});
      setAmbiguous([]);
      if (mode === 'create') return router.push(`/host/${r.slug}`);
      setVersion(r.version);
      setMessage({
        tone: 'ok',
        text: isDraft ? `Draft saved at ${new Date().toLocaleTimeString([], { timeStyle: 'short' })}.` : 'Changes saved.',
      });
      return router.refresh();
    }
    if (r.status === 'invalid') {
      setErrors(r.errors);
      setAmbiguous(r.ambiguous);
      return setMessage(quiet ? null : { tone: 'error', text: 'Nothing was saved. Fix the problems listed above.' });
    }
    if (r.status === 'confirm') return setConfirm(r.affected);
    setMessage({
      tone: 'error',
      text:
        r.status === 'conflict'
          ? 'Someone saved this event after you opened it, so your changes were not saved. Reload the page to see the latest version, then make your changes again.'
          : r.status === 'canceled'
            ? 'This event was canceled, so it can no longer be edited.'
            : r.status === 'denied'
              ? DENIED
              : r.status === 'unreachable'
                ? UNREACHABLE
                : 'Your changes could not be saved. Try again.',
    });
  }

  // EVT-001: a draft saves itself a moment after the host stops typing. A published event saves only on purpose.
  useEffect(() => {
    if (mode !== 'edit' || !isDraft || !dirty.current) return;
    const t = setTimeout(() => void save(false, true), 1500);
    return () => clearTimeout(t);
    // pending: edits made while a save was in flight are still dirty when it settles, so they get their own save.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save reads the latest state when the timer fires.
  }, [f, pending]);

  function submit(e: FormEvent) {
    e.preventDefault();
    void save(false);
  }

  const summary = (Object.keys(errors) as EventField[]).map((k) => ({ fieldId: ID[k], message: errors[k]! }));
  const choice = (field: 'start' | 'end') => {
    const a = ambiguous.find((x) => x.field === field);
    if (!a) return null;
    const key = field === 'start' ? 'startChoice' : 'endChoice';
    return (
      <fieldset className="grid gap-2 rounded-md border border-border bg-surface-sunken p-3">
        <legend className="px-1 font-semibold">Which {field === 'start' ? 'start' : 'end'} time do you mean?</legend>
        {(['earlier', 'later'] as const).map((c) => (
          <label key={c} className="flex min-h-11 items-center gap-3">
            <input type="radio" className="size-5" name={key} checked={f[key] === c} onChange={() => set(key, c)} />
            {c === 'earlier' ? 'The first' : 'The second'} one: {instant(new Date(a[c]), f.timeZone)}
          </label>
        ))}
      </fieldset>
    );
  };

  return (
    <form onSubmit={submit} className="grid gap-6" aria-busy={pending} noValidate>
      <ErrorSummary errors={summary} focusKey={attempt} />
      <TextField
        id={ID.title}
        label="Title"
        hint={`Up to 120 characters.`}
        value={f.title}
        maxLength={120}
        error={errors.title}
        onChange={(e) => set('title', e.target.value)}
        required
      />
      <div className="grid gap-1.5">
        <label htmlFor={ID.description} className="font-semibold">
          Description <span className="font-normal text-text-muted">(optional)</span>
        </label>
        <Hint id="event-description-hint">
          Plain text. Web links become clickable, and lines starting with “- ” become a list.
        </Hint>
        <ErrorLine id="event-description-error" message={errors.description} />
        <textarea
          id={ID.description}
          rows={5}
          value={f.description}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={`event-description-hint${errors.description ? ' event-description-error' : ''}`}
          onChange={(e) => set('description', e.target.value)}
          className={`${FIELD} py-2`}
        />
      </div>

      <fieldset className="grid gap-4">
        <legend className="mb-2 text-lg font-semibold">When</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5" checked={f.tbd} onChange={(e) => set('tbd', e.target.checked)} />
          Date to be announced
        </label>
        {!f.tbd && (
          <>
            <div className="grid gap-1.5">
              <span className="font-semibold" id="event-start-label">
                Starts
              </span>
              <ErrorLine id="event-start-error" message={errors.start} />
              <div className="grid grid-cols-2 gap-2">
                <input
                  id={ID.start}
                  type="date"
                  aria-label="Start date"
                  aria-invalid={errors.start ? true : undefined}
                  aria-describedby={errors.start ? 'event-start-error' : undefined}
                  value={f.startDate}
                  onChange={(e) => set('startDate', e.target.value)}
                  className={FIELD}
                />
                <input
                  type="time"
                  aria-label="Start time"
                  aria-invalid={errors.start ? true : undefined}
                  value={f.startTime}
                  onChange={(e) => set('startTime', e.target.value)}
                  className={FIELD}
                />
              </div>
              {choice('start')}
            </div>
            <div className="grid gap-1.5">
              <span className="font-semibold">
                Ends <span className="font-normal text-text-muted">(optional)</span>
              </span>
              <ErrorLine id="event-end-error" message={errors.end} />
              <div className="grid grid-cols-2 gap-2">
                <input
                  id={ID.end}
                  type="date"
                  aria-label="End date"
                  aria-invalid={errors.end ? true : undefined}
                  aria-describedby={errors.end ? 'event-end-error' : undefined}
                  value={f.endDate}
                  onChange={(e) => set('endDate', e.target.value)}
                  className={FIELD}
                />
                <input
                  type="time"
                  aria-label="End time"
                  aria-invalid={errors.end ? true : undefined}
                  value={f.endTime}
                  onChange={(e) => set('endTime', e.target.value)}
                  className={FIELD}
                />
              </div>
              {choice('end')}
            </div>
          </>
        )}
        <div className="grid gap-1.5">
          <label htmlFor={ID.timeZone} className="font-semibold">
            Time zone
          </label>
          <Hint id="event-zone-hint">Guests see the time in this zone, labelled with it.</Hint>
          <ErrorLine id="event-zone-error" message={errors.timeZone} />
          <select
            id={ID.timeZone}
            value={f.timeZone}
            aria-describedby={`event-zone-hint${errors.timeZone ? ' event-zone-error' : ''}`}
            aria-invalid={errors.timeZone ? true : undefined}
            onChange={(e) => set('timeZone', e.target.value)}
            className={FIELD}
          >
            {(zones.includes(f.timeZone) ? zones : [f.timeZone, ...zones]).map((z) => (
              <option key={z} value={z}>
                {z.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-2 text-lg font-semibold">Where</legend>
        <TextField
          id={ID.locationArea}
          label={
            <>
              Area <span className="font-normal text-text-muted">(optional)</span>
            </>
          }
          hint="A neighbourhood or city, like “Dhanmondi, Dhaka” or “Online”. Everyone who can see the event sees this."
          value={f.locationArea}
          maxLength={120}
          error={errors.locationArea}
          onChange={(e) => set('locationArea', e.target.value)}
        />
        <TextField
          id={ID.venue}
          label={
            <>
              Exact address or meeting link <span className="font-normal text-text-muted">(optional)</span>
            </>
          }
          hint="Shown only to you and to guests whose place is confirmed. Never in the link preview."
          value={f.venue}
          maxLength={500}
          error={errors.venue}
          onChange={(e) => set('venue', e.target.value)}
        />
      </fieldset>

      <TextField
        id={ID.capacity}
        label={
          <>
            Places <span className="font-normal text-text-muted">(optional)</span>
          </>
        }
        hint="The most people who can say they are going. Leave empty for no limit."
        inputMode="numeric"
        value={f.capacity}
        error={errors.capacity}
        onChange={(e) => set('capacity', e.target.value)}
      />

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-lg font-semibold">Who can see it</legend>
        <ErrorLine id="event-visibility-error" message={errors.visibility} />
        {VISIBILITY.map((o) => (
          <label key={o.value} className="flex gap-3 rounded-md border border-border bg-surface p-3">
            <input
              id={`event-visibility-${o.value}`}
              type="radio"
              className="mt-0.5 size-5 shrink-0"
              name="visibility"
              checked={f.visibility === o.value}
              onChange={() => set('visibility', o.value)}
              aria-describedby={`event-visibility-${o.value}-hint`}
            />
            <span className="grid gap-1">
              <span className="font-semibold">{o.label}</span>
              <span id={`event-visibility-${o.value}-hint`} className="text-sm text-text-muted">
                {o.hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {confirm !== null && (
        <div role="alert" className="grid gap-3 rounded-md border-2 border-accent bg-surface p-4">
          <p>
            This changes when or where the event happens for {confirm} {confirm === 1 ? 'guest who has' : 'guests who have'}{' '}
            answered Going or Maybe. They are not told automatically yet, so let them know yourself.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void save(true)} disabled={pending}>
              Save anyway
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Keep editing
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : mode === 'create' ? 'Create draft' : isDraft ? 'Save draft' : 'Save changes'}
        </Button>
        {mode === 'edit' && (
          <Button variant="secondary" onClick={() => router.push(`/host/${slug}`)}>
            Done
          </Button>
        )}
      </div>
      <p role="status" className={`min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
    </form>
  );
}
