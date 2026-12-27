import type { MeteorCommand } from "@knit-arcade/meteor-rush-server/messages";

/** The time of the browser, or of a test. */
export interface Timer {
  readonly now: () => number;
  /** Calls `run` once after this time. */
  readonly after: (milliseconds: number, run: () => void) => void;
}

export interface Controls {
  /** Whether the key steers the ship, so that nothing else should happen with it. */
  readonly press: (code: string) => boolean;
  readonly release: (code: string) => void;
  /** A mouse or a finger is at this horizontal place of the field. */
  readonly point: (x: number) => void;
  /** The window lost the focus, and will not hear of a release. */
  readonly loseFocus: () => void;
  /** The run goes on, or a new one began. Tells it what the player is doing now. */
  readonly repeat: () => void;
}

interface ControlsOptions {
  readonly send: (command: MeteorCommand) => void;
  readonly timer: Timer;
  /** While it says no, nothing is sent. Keys are still followed, because one may be released meanwhile. */
  readonly isSteerable: () => boolean;
}

/** The ends of the field. The ship stops before them. */
const DIRECTIONS: ReadonlyMap<string, number> = new Map([
  ["ArrowLeft", 0],
  ["KeyA", 0],
  ["ArrowRight", 360],
  ["KeyD", 360],
]);
const STOP: MeteorCommand = { kind: "stop" };
/** At most 18 commands in a second, whatever the player does. */
const PAUSE_MS = 55;
const PAUSE_OF_POINTER_MS = 100;

/** Turns what the player does into the two commands. */
// [impl:meteor-rush/fr-012#1]
export function createControls({ send, timer, isSteerable }: ControlsOptions): Controls {
  /** The held keys. The last one counts. */
  let held: string[] = [];
  let isSteeredByKeys = false;
  let sentAt = Number.NEGATIVE_INFINITY;
  /** The newest command that still has to wait. */
  let waiting: MeteorCommand | undefined;

  const sendWaiting = (): void => {
    if (waiting === undefined || !isSteerable()) return;
    send(waiting);
    waiting = undefined;
    sentAt = timer.now();
  };
  const request = (command: MeteorCommand, pauseMs: number): void => {
    if (!isSteerable()) return;
    const isScheduled = waiting !== undefined;
    waiting = command;
    const left = sentAt + pauseMs - timer.now();
    if (left <= 0) sendWaiting();
    else if (!isScheduled || pauseMs < PAUSE_OF_POINTER_MS) timer.after(left, sendWaiting);
  };
  const steerByKeys = (): void => {
    isSteeredByKeys = true;
    const x = DIRECTIONS.get(held.at(-1) ?? "");
    request(x === undefined ? STOP : { kind: "target", x }, PAUSE_MS);
  };

  return {
    press: (code) => {
      if (!DIRECTIONS.has(code)) return false;
      // A held key repeats its event.
      if (!held.includes(code)) {
        held = [...held, code];
        steerByKeys();
      }
      return true;
    },
    release: (code) => {
      if (!held.includes(code)) return;
      held = held.filter((other) => other !== code);
      steerByKeys();
    },
    point: (x) => {
      // A hand on the mouse trembles. That must not take the ship away from the keys.
      if (held.length > 0 || !isSteerable()) return;
      isSteeredByKeys = false;
      request({ kind: "target", x }, PAUSE_OF_POINTER_MS);
    },
    loseFocus: () => {
      if (held.length === 0) return;
      held = [];
      steerByKeys();
    },
    repeat: () => {
      waiting = undefined;
      if (isSteeredByKeys) steerByKeys();
    },
  };
}
