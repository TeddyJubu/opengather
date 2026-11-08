import type { Tx } from '@cool-events/db';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  messageId: string;
}

export interface EmailPort {
  send(message: EmailMessage): Promise<void>;
  /** True when the transport accepts connections. Never throws. */
  verify(): Promise<boolean>;
}

export interface JobQueue {
  enqueue(name: string, data: object): Promise<string>;
}

export type Transaction = <T>(fn: (tx: Tx, enqueue: (name: string, data: object) => Promise<string>) => Promise<T>) => Promise<T>;

/** Reads the currently valid sign-in code for an address from the auth library, or null if none is valid. */
export interface SignInCodes {
  current(email: string): Promise<string | null>;
}

/** docs/SECURITY.md "Initial abuse budgets"; every value is configurable (loadConfig). */
export interface AuthLimits {
  codeTtlSeconds: number;
  codeAttempts: number;
  resendDelaySeconds: number;
  /** Per address and requesting network. */
  codesPerRecipientPerHour: number;
  /** Per address across all networks: the email-bombing ceiling. */
  codesPerAddressPerHour: number;
  codesPerInstancePerHour: number;
  requestsPerIpPerMinute: number;
  /** AUTH-004: absolute lifetime of an event-scoped guest session, from its creation. */
  guestSessionTtlSeconds: number;
}
