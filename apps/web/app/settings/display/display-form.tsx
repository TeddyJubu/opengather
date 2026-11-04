'use client';

import { useState, type FormEvent } from 'react';
import type { Display } from '@/server/settings';
import { Button } from '@/ui/primitives';
import { saveDisplayAction } from '../actions';
import { DENIED, OFFLINE, UNREACHABLE, unreachable, type Message } from '../form-messages';

const GROUPS = [
  {
    key: 'theme',
    legend: 'Colour theme',
    options: [
      ['system', 'Match my device'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ],
  },
  {
    key: 'motion',
    legend: 'Motion',
    options: [
      ['system', 'Match my device'],
      ['reduce', 'Reduce motion'],
      ['allow', 'Allow motion'],
    ],
  },
  {
    key: 'contrast',
    legend: 'Contrast',
    options: [
      ['system', 'Match my device'],
      ['standard', 'Standard'],
      ['more', 'More contrast'],
    ],
  },
] as const;

export function DisplayForm({ initial }: { initial: Display }) {
  const [display, setDisplay] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!navigator.onLine) return setMessage({ tone: 'error', text: OFFLINE });
    setPending(true);
    const r = await saveDisplayAction(display).catch(unreachable);
    setPending(false);
    if (r.status === 'saved') {
      // Applied at once; the root layout sets the same attributes on every later page load. The swap happens under
      // data-motion="reduce" (transitions off) so controls never fade through unreadable in-between colours.
      const root = document.documentElement;
      root.dataset.motion = 'reduce';
      root.dataset.theme = r.display.theme;
      root.dataset.contrast = r.display.contrast;
      void root.offsetWidth; // flush styles before transitions come back
      root.dataset.motion = r.display.motion;
      return setMessage({ tone: 'ok', text: 'Display settings saved.' });
    }
    setMessage({
      tone: 'error',
      text: r.status === 'denied' ? DENIED : r.status === 'error' ? 'Your settings could not be saved. Try again.' : UNREACHABLE,
    });
  }

  return (
    <form onSubmit={save} className="grid gap-4" aria-busy={pending}>
      {GROUPS.map((g) => (
        // Locked while saving, as the notifications form is: a choice made mid-save would show as saved but not be.
        <fieldset key={g.key} disabled={pending} className="grid gap-2 rounded-md border border-border bg-surface p-4">
          <legend className="px-1 font-semibold">{g.legend}</legend>
          {g.options.map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                className="size-5"
                name={g.key}
                value={value}
                checked={display[g.key] === value}
                onChange={() => setDisplay((d) => ({ ...d, [g.key]: value }))}
              />
              {label}
            </label>
          ))}
        </fieldset>
      ))}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save display settings'}
        </Button>
      </div>
      <p role="status" className={`min-h-6 ${message?.tone === 'error' ? 'font-semibold text-danger' : ''}`}>
        {message?.text}
      </p>
    </form>
  );
}
