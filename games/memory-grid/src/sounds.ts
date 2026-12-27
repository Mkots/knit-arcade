import type { MemoryGridView } from "@knit-arcade/memory-grid-server/messages";

import type { ClientState } from "./client-state.ts";

type Sound = "opened" | "pair" | "mismatch" | "last-seconds" | "completed" | "lost";

interface Tone {
  readonly hertz: number;
  /** Both in seconds. */
  readonly start: number;
  readonly length: number;
}

/** Each sound is a few soft tones, like a small music box. */
const TONES: Readonly<Record<Sound, readonly Tone[]>> = {
  opened: [{ hertz: 523, start: 0, length: 0.09 }],
  pair: [
    { hertz: 659, start: 0, length: 0.14 },
    { hertz: 988, start: 0.1, length: 0.24 },
  ],
  mismatch: [
    { hertz: 330, start: 0, length: 0.14 },
    { hertz: 262, start: 0.11, length: 0.2 },
  ],
  "last-seconds": [
    { hertz: 784, start: 0, length: 0.08 },
    { hertz: 784, start: 0.16, length: 0.08 },
  ],
  completed: [523, 659, 784, 1047].map((hertz, index) => ({
    hertz,
    start: index * 0.13,
    length: index === 3 ? 0.5 : 0.18,
  })),
  lost: [392, 330, 262].map((hertz, index) => ({ hertz, start: index * 0.18, length: 0.3 })),
};
const VOLUME = 0.12;
const LAST_SECONDS = 10;

/** The sound that belongs to a change. */
export function findSound(previous: ClientState, next: ClientState): Sound | undefined {
  if (next.screen === "ended") return next.outcome === "completed" ? "completed" : "lost";
  if (next.screen === "offered") return "lost";
  if (next.screen !== "playing" || previous.screen !== "playing") return undefined;
  return findSoundOfTurn(previous.view, next.view) ?? findSoundOfTime(previous.view, next.view);
}

function findSoundOfTurn(previous: MemoryGridView, view: MemoryGridView): Sound | undefined {
  const { lastTurn, mismatches, allowance } = view;
  // The end follows its last turn at once, and has a sound of its own.
  if (lastTurn?.number === previous.lastTurn?.number || mismatches >= allowance) return undefined;
  return lastTurn?.kind;
}

function findSoundOfTime(previous: MemoryGridView, view: MemoryGridView): Sound | undefined {
  const isNear = view.remainingSeconds <= LAST_SECONDS && view.remainingSeconds > 0;
  return isNear && previous.remainingSeconds > LAST_SECONDS ? "last-seconds" : undefined;
}

/** Plays sounds after the first action of the player, because browsers demand it. */
export function createSounds() {
  let context: AudioContext | undefined;
  let isOn = false;
  let isAllowed = false;

  function play(sound: Sound): void {
    context ??= new AudioContext();
    // A silent device or a browser that refuses must not disturb the game.
    context.resume().catch(() => undefined);
    for (const { hertz, start, length } of TONES[sound]) {
      const from = context.currentTime + start;
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = hertz;
      volume.gain.setValueAtTime(VOLUME, from);
      volume.gain.exponentialRampToValueAtTime(0.001, from + length);
      oscillator.connect(volume).connect(context.destination);
      oscillator.start(from);
      oscillator.stop(from + length);
    }
  }

  return {
    turn: (on: boolean): void => {
      isOn = on;
    },
    /** The player did something. */
    allow: (): void => {
      isAllowed = true;
    },
    follow: (previous: ClientState, next: ClientState): void => {
      const sound = findSound(previous, next);
      if (sound === undefined || !isOn || !isAllowed) return;
      try {
        play(sound);
      } catch {
        // Everything that is heard is also seen.
      }
    },
  };
}
