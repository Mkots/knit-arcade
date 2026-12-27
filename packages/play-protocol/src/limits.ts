/** The largest `body` of a command, as JSON. */
export const MAX_COMMAND_BYTES = 4096;
export const MAX_CLIENT_MESSAGE_BYTES = 8192;
/** The largest `view` of a game, as JSON. */
export const MAX_VIEW_BYTES = 32_768;
/** In any window of one second. */
export const MAX_COMMANDS_PER_SECOND = 30;

/** From the open connection to `hello`. */
export const HELLO_TIMEOUT_MS = 5000;
/** The page sends `ping` when it has sent nothing else for this time. */
export const PING_INTERVAL_MS = 5000;
/** For both ends: after this time without a message, the connection is lost. */
export const SILENCE_TIMEOUT_MS = 20_000;
/** How long the Platform API may take to confirm a start or an offer. */
export const START_TIMEOUT_MS = 10_000;

const encoder = new TextEncoder();

/** The size of a text as it is sent. */
export function byteLength(text: string): number {
  return encoder.encode(text).length;
}
