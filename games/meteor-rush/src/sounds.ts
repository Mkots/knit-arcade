import type { ClientState } from "./client-state.ts";

type SoundName = "star" | "hit" | "defeat" | "completed";

/** Tones after each other: how high in hertz, and how long in seconds. */
interface Sound {
  readonly shape: OscillatorType;
  readonly tones: readonly (readonly [hertz: number, seconds: number])[];
}

/** All sounds of the game. They are calculated here, and no file is loaded. */
const SOUNDS: Readonly<Record<SoundName, Sound>> = {
  star: {
    shape: "triangle",
    tones: [
      [660, 0.07],
      [990, 0.14],
    ],
  },
  hit: {
    shape: "square",
    tones: [
      [150, 0.08],
      [90, 0.16],
    ],
  },
  defeat: {
    shape: "triangle",
    tones: [
      [330, 0.16],
      [262, 0.16],
      [196, 0.32],
    ],
  },
  completed: {
    shape: "triangle",
    tones: [
      [392, 0.12],
      [523, 0.12],
      [659, 0.12],
      [784, 0.36],
    ],
  },
};
const VOLUME = 0.12;

export interface Sounds {
  readonly play: (name: SoundName) => void;
  readonly setEnabled: (isEnabled: boolean) => void;
  /** The visitor did something, so the browser may allow sound from now on. */
  readonly unlock: () => void;
}

/** Plays nothing before the first input, because a browser refuses it. No error of the audio system reaches the game. */
export function createSounds(): Sounds {
  let context: AudioContext | undefined;
  let isEnabled = false;
  let isUnlocked = false;

  const start = (): void => {
    if (!isEnabled || !isUnlocked) return;
    try {
      context ??= new AudioContext();
      context.resume().catch(() => {});
    } catch {
      // There is no audio device.
    }
  };
  return {
    play: (name) => {
      if (isEnabled && context?.state === "running") playTones(context, SOUNDS[name]);
    },
    setEnabled: (value) => {
      isEnabled = value;
      if (value) start();
      else context?.suspend().catch(() => {});
    },
    unlock: () => {
      if (isUnlocked) return;
      isUnlocked = true;
      start();
    },
  };
}

function playTones(context: AudioContext, { shape, tones }: Sound): void {
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = shape;
  oscillator.connect(volume).connect(context.destination);
  let time = context.currentTime;
  oscillator.start(time);
  volume.gain.setValueAtTime(VOLUME, time);
  for (const [hertz, seconds] of tones) {
    oscillator.frequency.setValueAtTime(hertz, time);
    time += seconds;
  }
  volume.gain.exponentialRampToValueAtTime(0.001, time);
  oscillator.stop(time);
}

/** The sound of a change, if it has one. */
export function findSound(before: ClientState, after: ClientState): SoundName | undefined {
  if (after.phase === "ended" && before.phase !== "ended") {
    return after.result?.outcome === "completed" ? "completed" : undefined;
  }
  if (before.view === undefined || after.view === undefined) return undefined;
  if (after.view.hits > before.view.hits) return after.view.lives === 0 ? "defeat" : "hit";
  return after.view.collected > before.view.collected ? "star" : undefined;
}
