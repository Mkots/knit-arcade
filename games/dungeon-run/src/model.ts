import type { GamePreferences, GameProgress } from "@knit-arcade/game-sdk";

import type { ClientState } from "./client-state.ts";
import type { Journal } from "./journal.ts";
import type { Language } from "./texts/index.ts";

/** Everything that the parts of the page show. */
export interface Model {
  readonly state: ClientState;
  /** Until the start screen can be shown. */
  readonly isPreparing: boolean;
  readonly journal: Journal;
  readonly isJournalFailed: boolean;
  readonly progress: GameProgress | undefined;
  readonly language: Language;
  readonly preferences: GamePreferences;
  /** Whether the platform offers purchases. */
  readonly hasPurchases: boolean;
  /** False if the browser cannot draw the floor. */
  readonly isPictured: boolean;
}

/** A piece of the page. It is created once, and shows each new model. */
export interface Part {
  readonly element: HTMLElement;
  readonly show: (model: Model) => void;
}
