import {
  BYE_CLOSE_CODES,
  type ByeReason,
  byteLength,
  type ServerMessage,
} from "@knit-arcade/play-protocol";

/** The end of a WebSocket, as far as sending needs it. */
export interface PlaySocket {
  /** Calls `onSent` when the text has left the process, or will never do so. */
  readonly send: (text: string, onSent: () => void) => void;
  /** The bytes that wait in this process. */
  readonly bufferedAmount: () => number;
  readonly close: (code: number) => void;
  readonly terminate: () => void;
  /** Stops reading, and goes on. */
  readonly pause: () => void;
  readonly resume: () => void;
}

type WithView = Extract<ServerMessage, { view?: unknown }>;
type WithoutView<Message> = Message extends unknown ? Omit<Message, "view"> : never;
type Head = WithoutView<WithView>;
type Plain = Exclude<ServerMessage, WithView | { type: "bye" }>;

/** What a session can do with its page. */
export interface PlayConnection {
  readonly send: (message: Plain) => void;
  /** A message with a complete view, which makes every older one needless. */
  readonly sendView: (head: Head, view: string) => void;
  /** A state that a newer one may replace while the receiver is slow. */
  readonly sendState: (head: Head, view: string) => void;
  /** Says the reason and closes. */
  readonly close: (reason: ByeReason) => void;
  readonly pause: () => void;
  readonly resume: () => void;
}

const SLOW_BYTES = 64 * 1024;
const MAX_WAITING_BYTES = 256 * 1024;

/** Sends to one page. For a slow receiver, only the newest state is kept, so the memory does not grow with it. */
export function createOutbox(socket: PlaySocket): PlayConnection {
  let waitingState: string | undefined;
  let isClosed = false;

  function write(text: string): void {
    if (isClosed) return;
    socket.send(text, sendWaitingState);
    const waiting = waitingState === undefined ? 0 : byteLength(waitingState);
    if (socket.bufferedAmount() + waiting <= MAX_WAITING_BYTES) return;
    isClosed = true;
    socket.terminate();
  }

  function sendWaitingState(): void {
    if (waitingState === undefined || socket.bufferedAmount() > SLOW_BYTES) return;
    const text = waitingState;
    waitingState = undefined;
    write(text);
  }

  return {
    send: (message) => {
      // The player sees how the game ended before the result.
      if (message.type === "ended" && waitingState !== undefined) {
        const text = waitingState;
        waitingState = undefined;
        write(text);
      }
      write(JSON.stringify(message));
    },
    sendView: (head, view) => {
      waitingState = undefined;
      write(insertView(head, view));
    },
    sendState: (head, view) => {
      waitingState = insertView(head, view);
      sendWaitingState();
    },
    close: (reason) => {
      write(JSON.stringify({ type: "bye", reason } satisfies ServerMessage));
      isClosed = true;
      socket.close(BYE_CLOSE_CODES[reason]);
    },
    pause: socket.pause,
    resume: socket.resume,
  };
}

/** The view is text already, and may be large. So it is not parsed only to be written again. */
function insertView(head: Head, view: string): string {
  return `${JSON.stringify(head).slice(0, -1)},"view":${view}}`;
}
