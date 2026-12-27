import type { GameModule } from "@knit-arcade/game-module";

import { type Attempt, startAttempt } from "./attempt.ts";
import { applyContinue } from "./continue.ts";
import { dealCards } from "./deck.ts";
import {
  commandSchema,
  MEMORY_GRID_VERSION,
  type MemoryGridCommand,
  type MemoryGridView,
  viewSchema,
} from "./messages.ts";
import { resultOf, statusOf } from "./result.ts";
import { passSecond, STEPS_PER_SECOND } from "./time.ts";
import { selectCard } from "./turns.ts";
import { showAttempt } from "./view.ts";

/** The rules of Memory Grid, as the Game Server runs them. */
const memoryGrid: GameModule<Attempt, MemoryGridCommand, MemoryGridView> = {
  contract: 1,
  gameId: "memory-grid",
  version: MEMORY_GRID_VERSION,
  tickRate: STEPS_PER_SECOND,
  commandSchema,
  viewSchema,
  create: ({ seed }) => startAttempt(dealCards(seed)),
  onCommand: (attempt, { card }) => selectCard(attempt, card),
  tick: (attempt, { elapsedMs }) => passSecond(attempt, elapsedMs),
  status: statusOf,
  view: showAttempt,
  result: resultOf,
  continue: applyContinue,
};

export default memoryGrid;
