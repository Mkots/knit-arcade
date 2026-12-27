import type { Command, Direction } from "@knit-arcade/dungeon-run-server/messages";
import type { SentCommand } from "@knit-arcade/game-sdk";

const KEYS: ReadonlyMap<string, Command> = new Map(
  (
    [
      ["up", ["arrowup", "w"]],
      ["right", ["arrowright", "d"]],
      ["down", ["arrowdown", "s"]],
      ["left", ["arrowleft", "a"]],
    ] satisfies [Direction, string[]][]
  )
    .flatMap(([direction, keys]) =>
      keys.map((key): [string, Command] => [key, { kind: "move", direction }]),
    )
    .concat([[" ", { kind: "wait" }]]),
);

/** A held key walks at a pace that a person can stop. A new press never waits for it. */
const PACE_MS = 180;

interface ControlsOptions {
  readonly send: (command: Command) => SentCommand;
  readonly canPlay: () => boolean;
  readonly now: () => number;
  /** Calls the function later. */
  readonly wait: (run: () => void, milliseconds: number) => void;
}

export interface Controls {
  /** A button, or a cell of the floor. */
  readonly choose: (command: Command) => void;
  /** Returns whether the key belongs to the game. */
  readonly keyDown: (key: string) => boolean;
  readonly keyUp: (key: string) => void;
  /** Every key counts as up, because the window does not hear of it any more. */
  readonly releaseAll: () => void;
  /** Commands up to this number were handled. */
  readonly handled: (lastSeq: number, hadEffect: boolean) => void;
  /** Nothing is on its way any more, for example after a pause. */
  readonly reset: () => void;
}

/** Turns every kind of input into one command at a time. Input before the answer to the last one is dropped. */
// The tag of FR-013 belongs here.
export function createControls({ send, canPlay, now, wait }: ControlsOptions): Controls {
  /** The number of the command that waits for its answer. */
  let onItsWay: number | undefined;
  let sentAt = Number.NEGATIVE_INFINITY;
  /** The keys that are down. The last one counts. */
  let held: string[] = [];

  function choose(command: Command): void {
    if (onItsWay !== undefined || !canPlay()) return;
    const { seq, accepted } = send(command);
    onItsWay = seq;
    sentAt = now();
    accepted.catch(() => free(seq));
  }

  function free(seq: number): void {
    if (onItsWay !== undefined && seq >= onItsWay) onItsWay = undefined;
  }

  function repeat(): void {
    const command = KEYS.get(held.at(-1) ?? "");
    if (command === undefined) return;
    const rest = sentAt + PACE_MS - now();
    if (rest <= 0) choose(command);
    else wait(repeat, rest);
  }

  return {
    choose,
    keyDown: (key) => {
      const name = key.toLowerCase();
      const command = KEYS.get(name);
      if (command === undefined) return false;
      if (!held.includes(name)) {
        held.push(name);
        choose(command);
      }
      return true;
    },
    keyUp: (key) => {
      held = held.filter((name) => name !== key.toLowerCase());
    },
    releaseAll: () => {
      held = [];
    },
    handled: (lastSeq, hadEffect) => {
      if (onItsWay === undefined || lastSeq < onItsWay) return;
      free(lastSeq);
      // Nobody walks against a wall again and again.
      if (hadEffect) repeat();
      else held = [];
    },
    reset: () => {
      onItsWay = undefined;
    },
  };
}
