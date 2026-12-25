/** The parts of `MessageEvent` that matter for the protocol. */
export interface IncomingMessage {
  readonly data: unknown;
  readonly origin: string;
  readonly source: unknown;
}

/** A window that receives messages. */
export interface MessageReceiver {
  addEventListener(type: "message", listener: (event: IncomingMessage) => void): void;
  removeEventListener(type: "message", listener: (event: IncomingMessage) => void): void;
}

/** A window that messages are sent to. */
export interface MessageTarget {
  postMessage(message: unknown, targetOrigin: string): void;
}
