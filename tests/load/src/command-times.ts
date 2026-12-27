import type { ServerMessage } from "@knit-arcade/play-protocol";

import type { Sample } from "./samples.ts";

/** Longer than the 5 seconds after which the gateway gives up, so that its answer is seen. */
export const ANSWER_TIMEOUT_MS = 10_000;

export interface CommandTimes {
  readonly sent: (seq: number, plannedAt: number) => void;
  /** Takes each message of the Game Server, and gives the commands that it answers. */
  readonly receive: (message: ServerMessage, now: number) => Sample[];
  /** The commands that waited too long. */
  readonly expire: (now: number) => Sample[];
  /** The commands that are still open. Nobody answers them after a broken connection. */
  readonly breakOff: (now: number) => Sample[];
}

/** Finds out how long each command of a connection took, until the first message that contains its effect. */
export function createCommandTimes(): CommandTimes {
  const waiting = new Map<number, number>();
  const finish = (
    isFinished: (seq: number, plannedAt: number) => boolean,
    now: number,
    result: Pick<Sample, "outcome" | "code">,
  ): Sample[] => {
    const finished = [...waiting].filter(([seq, plannedAt]) => isFinished(seq, plannedAt));
    return finished.map(([seq, at]) => {
      waiting.delete(seq);
      return Object.assign({ measure: "command" as const, at, ms: now - at }, result);
    });
  };
  return {
    sent: (seq, plannedAt) => {
      waiting.set(seq, plannedAt);
    },
    receive: (message, now) => {
      // The game was over before the others arrived, so they have no effect and no answer.
      if (message.type === "ended") waiting.clear();
      if (message.type === "rejected") {
        const refusal = { outcome: "refused", code: message.reason } as const;
        return finish((seq) => seq === message.seq, now, refusal);
      }
      const last = readLast(message);
      return finish((seq) => seq <= last, now, { outcome: "answered" });
    },
    expire: (now) =>
      finish((_, plannedAt) => now - plannedAt >= ANSWER_TIMEOUT_MS, now, {
        outcome: "failed",
        code: "timeout",
      }),
    breakOff: (now) => finish(() => true, now, { outcome: "failed", code: "connection_lost" }),
  };
}

/** The number of the last command whose effect is known with this message. */
function readLast(message: ServerMessage): number {
  if (message.type === "ack") return message.seq;
  return message.type === "state" || message.type === "resync" ? message.ack : 0;
}
