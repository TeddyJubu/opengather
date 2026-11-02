import { MAILPIT_URL } from './env.ts';

interface MailpitMessage {
  ID: string;
  MessageID: string;
  Subject: string;
  To: { Address: string }[];
}

/** Polls the Mailpit API until a message with this Message-ID arrives (condition wait, not a fixed sleep). */
export async function waitForMessage(messageId: string, timeoutMs = 20_000): Promise<MailpitMessage> {
  const id = messageId.replace(/^<|>$/g, '');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=100`);
    if (!res.ok) throw new Error(`Mailpit API returned ${res.status}`);
    const { messages } = (await res.json()) as { messages: MailpitMessage[] };
    const found = messages.find((m) => m.MessageID === id);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No message ${id} reached Mailpit within ${timeoutMs} ms`);
}

/** Polls until a message addressed to `to` arrives, then returns it with its plain-text body. */
export async function waitForMessageTo(to: string, timeoutMs = 20_000): Promise<MailpitMessage & { Text: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    if (!res.ok) throw new Error(`Mailpit API returned ${res.status}`);
    const { messages } = (await res.json()) as { messages: MailpitMessage[] };
    if (messages[0]) {
      const full = await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`);
      return { ...messages[0], ...((await full.json()) as { Text: string }) };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No message to ${to} reached Mailpit within ${timeoutMs} ms`);
}

/** All messages currently addressed to `to`. */
export async function messagesTo(to: string): Promise<MailpitMessage[]> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await res.json()) as { messages: MailpitMessage[] }).messages;
}

export const codeIn = (text: string) => /sign-in code is (\d{6})/.exec(text)?.[1] ?? null;
