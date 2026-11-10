'use server';

import { logFailure } from '@/server/guard';
import { ForbiddenError, INTENTS, participationPhase, respond, type Intent, type ParticipationPhase } from '@/server/invitations';

export type RsvpState = { status: 'saved'; phase: ParticipationPhase } | { status: 'full' | 'closed' | 'denied' | 'error' };

export async function saveRsvp(slug: string, intent: Intent): Promise<RsvpState> {
  if (typeof slug !== 'string' || !INTENTS.includes(intent)) return { status: 'error' };
  try {
    const r = await respond(slug, intent);
    if (r.status !== 'saved') return { status: r.status };
    // The phase, not its label: the confirmation copy is keyed on the state the server actually reached.
    return { status: 'saved', phase: participationPhase(r.participation) };
  } catch (err) {
    if (err instanceof ForbiddenError) return { status: 'denied' };
    logFailure('[rsvp] response could not be saved', err);
    return { status: 'error' };
  }
}
