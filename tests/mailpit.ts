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
