import type { Event, View } from "@knit-arcade/dungeon-run-server/messages";

export type Sound = "step" | "hit" | "hurt" | "chest" | "stairs" | "defeat" | "completed";

interface Tone {
  readonly wave: OscillatorType;
  /** Frequencies in hertz, one after the other. */
  readonly notes: readonly number[];
  readonly seconds: number;
  readonly volume: number;
}

/** Every sound is calculated from a few notes that were written for this game. */
const TONES: Readonly<Record<Sound, Tone>> = {
  step: { wave: "sine", notes: [196, 165], seconds: 0.05, volume: 0.15 },
  hit: { wave: "square", notes: [330, 220, 147], seconds: 0.04, volume: 0.08 },
  hurt: { wave: "sawtooth", notes: [185, 139, 98], seconds: 0.07, volume: 0.12 },
  chest: { wave: "triangle", notes: [523, 659, 784, 1047], seconds: 0.07, volume: 0.2 },
  stairs: { wave: "triangle", notes: [440, 370, 294, 220], seconds: 0.08, volume: 0.2 },
  defeat: { wave: "triangle", notes: [294, 262, 208, 147], seconds: 0.16, volume: 0.2 },
  completed: {
    wave: "triangle",
    notes: [392, 523, 659, 784, 659, 1047],
    seconds: 0.12,
    volume: 0.2,
  },
};

/** The first of these that happened in a turn is heard, and never several at once. */
const LOUDEST_FIRST: readonly (readonly [Event["type"], Sound])[] = [
  ["completed", "completed"],
  ["defeated", "defeat"],
  ["hurt", "hurt"],
  ["floor_cleared", "stairs"],
  ["chest_opened", "chest"],
  ["attacked", "hit"],
  ["stepped", "step"],
];

export function chooseSound({ lastTurn }: View): Sound | undefined {
  const happened = new Set(lastTurn.map(({ type }) => type));
  return LOUDEST_FIRST.find(([type]) => happened.has(type))?.[1];
}

/** Plays sounds as long as they are wanted. The game goes on if the browser cannot. */
export function createSounds(): {
  play: (sound: Sound) => void;
  allow: (isAllowed: boolean) => void;
} {
  let isAllowed = false;
  let context: AudioContext | undefined;

  function play(sound: Sound): void {
    if (!isAllowed) return;
    try {
      context ??= new AudioContext();
      // A browser holds sound back until the first input.
      if (context.state === "suspended") void context.resume().catch(() => undefined);
      playTone(context, TONES[sound]);
    } catch {
      // Nothing depends on a sound.
    }
  }

  return {
    play,
    allow: (wanted) => {
      isAllowed = wanted;
      if (!wanted) void context?.suspend().catch(() => undefined);
    },
  };
}

function playTone(context: AudioContext, { wave, notes, seconds, volume }: Tone): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime;
  const end = start + notes.length * seconds;
  oscillator.type = wave;
  for (const [index, note] of notes.entries()) {
    oscillator.frequency.setValueAtTime(note, start + index * seconds);
  }
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(end);
}
