import { byteLength, MAX_COMMAND_BYTES, MAX_COMMANDS_PER_SECOND } from "@knit-arcade/play-protocol";

const WINDOW_MS = 1000;

export interface CommandRate {
  /** Whether a command that arrived at this moment may be handled. Only then does it count. */
  readonly take: (arrivedAt: number) => boolean;
}

/** Lets 30 commands of a session pass in any window of one second. */
// [impl:game-server/fr-008#1]
export function createCommandRate(): CommandRate {
  const handledAt: number[] = [];
  return {
    take: (arrivedAt) => {
      const [oldest] = handledAt;
      if (handledAt.length >= MAX_COMMANDS_PER_SECOND) {
        if (oldest !== undefined && arrivedAt - oldest < WINDOW_MS) return false;
        handledAt.shift();
      }
      handledAt.push(arrivedAt);
      return true;
    },
  };
}

/** Whether the body of a command is too large, which only needs measuring if its whole message is. */
export function isCommandTooLarge(body: unknown, messageBytes: number): boolean {
  return messageBytes > MAX_COMMAND_BYTES && byteLength(JSON.stringify(body)) > MAX_COMMAND_BYTES;
}
