import type { MethodPayloads } from "@knit-arcade/game-protocol";

type GameCommand = MethodPayloads["play.command"];

/**
 * The Game Server counts the commands of a session, and the game counts those since it was loaded. A command that the page
 * refuses has a number for the game and none for the server, so it leaves no gap there.
 */
interface CommandNumbers {
  /** Gives a command its number for the server. */
  readonly add: (command: GameCommand) => number;
  /** The server has handled everything up to this number. */
  readonly handle: (ack: number) => void;
  /** The server goes on after this number, and has never got anything behind it. */
  readonly goOnAfter: (ack: number) => void;
  /** The game was loaded again and counts from the beginning. */
  readonly restart: () => void;
  /** The highest number of the game that was handled. */
  readonly lastSeq: () => number;
}

export function countCommands(): CommandNumbers {
  let next = 1;
  let lastSeq = 0;
  let waiting: { readonly number: number; readonly seq: number }[] = [];

  const handle = (ack: number): void => {
    lastSeq = waiting.findLast(({ number }) => number <= ack)?.seq ?? lastSeq;
    waiting = waiting.filter(({ number }) => number > ack);
  };
  return {
    add: ({ seq }) => {
      const number = next;
      next += 1;
      waiting.push({ number, seq });
      return number;
    },
    handle,
    goOnAfter: (ack) => {
      handle(ack);
      waiting = [];
      next = ack + 1;
    },
    restart: () => {
      lastSeq = 0;
      waiting = waiting.map(({ number }) => ({ number, seq: 0 }));
    },
    lastSeq: () => lastSeq,
  };
}
