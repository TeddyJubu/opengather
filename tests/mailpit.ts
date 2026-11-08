import { MAILPIT_URL } from './env.ts';

interface MailpitMessage {
  ID: string;
  MessageID: string;
  Subject: string;
  To: { Address: string }[];
}

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/${path}`);
  if (!res.ok) throw new Error(`Mailpit API returned ${res.status}`);
  return (await res.json()) as T;
}

/** Messages matching a Mailpit search query, newest first. */
export const search = async (query: string) =>
  (await api<{ messages: MailpitMessage[] }>(`search?query=${encodeURIComponent(query)}`)).messages;

/** All messages currently addressed to `to`. */
export const messagesTo = (to: string) => search(`to:"${to}"`);

/** A message's plain-text body. */
export const textOf = async (id: string) => (await api<{ Text: string }>(`message/${id}`)).Text;

/** Polls `probe` until it returns a value (a condition wait, not a fixed sleep). */
export async function poll<T>(probe: () => Promise<T | null | undefined>, timeoutMs: number, failure: string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await probe();
    if (found != null) return found;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${failure} within ${timeoutMs} ms`);
}

/** Polls until a message with this Message-ID arrives. */
export function waitForMessage(messageId: string, timeoutMs = 20_000): Promise<MailpitMessage> {
  const id = messageId.replace(/^<|>$/g, '');
  return poll(
    async () => (await api<{ messages: MailpitMessage[] }>('messages?limit=100')).messages.find((m) => m.MessageID === id),
    timeoutMs,
    `No message ${id} reached Mailpit`,
  );
}

/** Polls until a message addressed to `to` arrives, then returns it with its plain-text body. */
export function waitForMessageTo(to: string, timeoutMs = 20_000): Promise<MailpitMessage & { Text: string }> {
  return poll(
    async () => {
      const [newest] = await messagesTo(to);
      return newest && { ...newest, Text: await textOf(newest.ID) };
    },
    timeoutMs,
    `No message to ${to} reached Mailpit`,
  );
}

export const codeIn = (text: string) => /sign-in code is (\d{6})/.exec(text)?.[1] ?? null;
