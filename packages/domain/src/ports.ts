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
