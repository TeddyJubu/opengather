import {
  codeRequestHistory,
  findEventBySlug,
  findInvitation,
  hasActiveInvitation,
  insertCodeRequest,
  latestCodeRequest,
  lockCodeRequests,
  promoteToAccount,
} from '@cool-events/db';
import type { Actor } from './actor.ts';
import { PRODUCT_NAME } from './brand.ts';
import { authorize } from './policy.ts';
import type { AuthLimits } from './ports.ts';
import type { SystemDeps } from './system.ts';

export const SIGN_IN_CODE_JOB = 'auth-sign-in-code';
const HOUR_MS = 3_600_000;

export const DEFAULT_AUTH_LIMITS: AuthLimits = {
  codeTtlSeconds: 600,
  codeAttempts: 5,
  resendDelaySeconds: 60,
  codesPerRecipientPerHour: 5,
  codesPerAddressPerHour: 20,
  codesPerInstancePerHour: 1000,
  requestsPerIpPerMinute: 10,
  guestSessionTtlSeconds: 86_400,
};

/**
 * Seconds the caller must wait before another code may go to this address, or 0 to allow it.
 * The resend delay and the hourly budget count requests for this address *from this network* (newest first), so an
 * attacker elsewhere cannot spend the owner's budget; a higher per-address ceiling and an instance-wide cap bound
 * email bombing from many networks. The answer is the same whether or not an account exists.
 */
export function codeRequestWait(
  history: { fromNetwork: Date[]; forAddress: number; instance: number },
  now: Date,
  limits: AuthLimits,
): number {
  const ago = (d: Date) => (now.getTime() - d.getTime()) / 1000;
  const recent = history.fromNetwork;
  if (history.instance >= limits.codesPerInstancePerHour || history.forAddress >= limits.codesPerAddressPerHour) return 3600;
  const resend = recent[0] ? limits.resendDelaySeconds - ago(recent[0]) : 0;
  // The hourly budget frees up when the oldest request still inside the hour leaves it.
  const budget = recent.length >= limits.codesPerRecipientPerHour ? 3600 - ago(recent[limits.codesPerRecipientPerHour - 1]!) : 0;
  return Math.max(0, Math.ceil(Math.max(resend, budget)));
}

export async function signInCodeWait(deps: SystemDeps, email: string, network: string): Promise<number> {
  const now = deps.now();
  const history = await codeRequestHistory(deps.db, email, network, new Date(now.getTime() - HOUR_MS));
  return codeRequestWait(history, now, deps.authLimits);
}

/**
 * Re-checks the budgets, records the request and enqueues its delivery in one transaction (ADR-023), after the auth
 * library stored the code. A per-address lock makes the check and the insert atomic, so concurrent requests cannot all
 * pass the same budget. Returns the wait in seconds when over budget (nothing is recorded or sent), otherwise 0.
 * The job carries only the request id: no address and no code reach the queue tables.
 */
export async function requestSignInCodeDelivery(deps: SystemDeps, email: string, network: string): Promise<number> {
  const now = deps.now();
  return deps.transaction(async (tx, enqueue) => {
    await lockCodeRequests(tx, email);
    const wait = codeRequestWait(
      await codeRequestHistory(tx, email, network, new Date(now.getTime() - HOUR_MS)),
      now,
      deps.authLimits,
    );
    if (wait > 0) return wait;
    const id = await insertCodeRequest(tx, email, network, now, new Date(now.getTime() - 24 * HOUR_MS));
    await enqueue(SIGN_IN_CODE_JOB, { requestId: id });
    return 0;
  });
}

/**
 * Worker handler, at least once. A superseded request sends nothing (the newer job sends the same current code), and
 * an expired or used code is never sent. The stable Message-ID lets a retried send be recognised as a duplicate.
 */
export async function deliverSignInCode(deps: SystemDeps, actor: Actor, requestId: string): Promise<'sent' | 'skipped'> {
  authorize(actor, 'system.deliverSignInCode', deps.mode);
  const req = await latestCodeRequest(deps.db, requestId);
  const code = req && (await deps.signInCodes.current(req.email));
  if (!req || !code) return 'skipped';
  const minutes = Math.round(deps.authLimits.codeTtlSeconds / 60);
  await deps.email.send({
    to: req.email,
    // The code stays out of the subject so it does not show on a lock screen.
    subject: `Your ${PRODUCT_NAME} sign-in code`,
    text:
      `Your sign-in code is ${code}\n\nIt expires in ${minutes} minutes and works once. ` +
      `If you did not ask for it, you can ignore this email; nobody can sign in without the code.\n`,
    messageId: `<sign-in-code-${requestId}@cool-events.invalid>`,
  });
  return 'sent';
}

/**
 * ADR-024: the guest scope for a verified email. The request only names the event (by its link slug); the scope is
 * granted when that email holds an active invitation to it, or the event is open to its link (ADR-031). Unknown links
 * and missing invitations look the same.
 */
export async function guestScopeFor(deps: SystemDeps, verifiedEmail: string, slug: string): Promise<string | null> {
  const event = await findEventBySlug(deps.db, slug);
  if (!event) return null;
  if (await hasActiveInvitation(deps.db, event.id, verifiedEmail)) return event.id;
  // ADR-031: an unlisted or public event's link is its viewing grant, so any verified address may answer it, unless
  // the host removed that address (a revoked invitation).
  const open = event.status === 'published' && event.visibility !== 'invite_only';
  return open && !(await findInvitation(deps.db, event.id, verifiedEmail)) ? event.id : null;
}

/**
 * AUTH-003: an explicit "create an account" sign-in promotes the verified identity in place. Participations already
 * belong to that identity, so nothing is copied or merged, and no record of a different address is ever touched.
 */
export async function claimAccount(deps: SystemDeps, userId: string): Promise<{ created: boolean }> {
  return { created: await promoteToAccount(deps.db, userId, deps.now()) };
}
