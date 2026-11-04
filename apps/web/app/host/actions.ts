'use server';

import { revalidatePath } from 'next/cache';
import {
  cancel,
  editEvent,
  ForbiddenError,
  invite,
  newEvent,
  previewInvites,
  publish,
  removeFromEvent,
  type EventInput,
  type InviteResult,
  type PublishResult,
  type SaveResult,
} from '@/server/hosting';

type Failure = { status: 'denied' | 'error' };

// A server action is a public POST endpoint: its arguments are checked here, whatever the TypeScript types claim.
const isString = (v: unknown): v is string => typeof v === 'string';
const STRING_FIELDS = [
  'title',
  'description',
  'startDate',
  'startTime',
  'startChoice',
  'endDate',
  'endTime',
  'endChoice',
  'timeZone',
  'locationArea',
  'venue',
  'capacity',
  'visibility',
] as const;
const isInput = (v: unknown): v is EventInput => {
  const f = v as Record<string, unknown> | null;
  return !!f && typeof f.tbd === 'boolean' && STRING_FIELDS.every((k) => isString(f[k]) && f[k].length <= 10_000);
};

async function guarded<T>(label: string, fn: () => Promise<T>): Promise<T | Failure> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ForbiddenError) return { status: 'denied' };
    // Only the error class and code: a driver error can quote private values in its message.
    console.error(`[host] ${label} failed`, err instanceof Error ? err.name : 'unknown', (err as { code?: unknown }).code ?? '');
    return { status: 'error' };
  }
}

export type SaveState = SaveResult | Failure;

export async function createEventAction(input: EventInput): Promise<SaveState> {
  if (!isInput(input)) return { status: 'error' };
  return guarded('create', () => newEvent(input));
}

export async function saveEventAction(slug: string, input: EventInput, version: number, confirmed: boolean): Promise<SaveState> {
  if (!isString(slug) || !isInput(input) || !Number.isInteger(version) || typeof confirmed !== 'boolean')
    return { status: 'error' };
  const r = await guarded('save', () => editEvent(slug, input, version, confirmed));
  if (r.status === 'saved') revalidatePath(`/host/${slug}`);
  return r;
}

export async function publishAction(slug: string): Promise<PublishResult | Failure> {
  if (!isString(slug)) return { status: 'error' };
  const r = await guarded('publish', () => publish(slug));
  revalidatePath(`/host/${slug}`);
  return r;
}

export async function cancelAction(slug: string): Promise<{ status: 'deleted' | 'canceled' } | Failure> {
  if (!isString(slug)) return { status: 'error' };
  const r = await guarded('cancel', () => cancel(slug));
  revalidatePath('/host');
  return r;
}

export type PreviewState =
  { status: 'preview'; valid: string[]; invalid: string[]; skipped: string[]; tooMany: boolean } | Failure;

export async function previewInvitesAction(slug: string, raw: string): Promise<PreviewState> {
  if (!isString(slug) || !isString(raw) || raw.length > 50_000) return { status: 'error' };
  return guarded('preview', async () => ({ status: 'preview' as const, ...(await previewInvites(slug, raw)) }));
}

export async function sendInvitesAction(slug: string, emails: string[]): Promise<InviteResult | Failure> {
  // 254: the longest valid address, as the preview enforces (a direct call skips the preview).
  if (!isString(slug) || !Array.isArray(emails) || emails.length > 500 || !emails.every((e) => isString(e) && e.length <= 254))
    return { status: 'error' };
  const r = await guarded('invite', () => invite(slug, emails));
  revalidatePath(`/host/${slug}`);
  return r;
}

export async function removeGuestAction(slug: string, email: string): Promise<{ status: 'removed' } | Failure> {
  if (!isString(slug) || !isString(email)) return { status: 'error' };
  const r = await guarded('remove guest', async () => {
    await removeFromEvent(slug, email);
    return { status: 'removed' as const };
  });
  revalidatePath(`/host/${slug}`);
  return r;
}
