import { describeGameModule } from "@knit-arcade/game-module/testing";
import * as fc from "fast-check";

import memoryGrid from "./index.ts";
import type { MemoryGridCommand, MemoryGridView } from "./messages.ts";

describeGameModule(memoryGrid, {
  // Tries the closed cards from the first one on, and finds or loses in the end.
  play: ({ cards, lastTurn }: MemoryGridView): MemoryGridCommand => {
    const closed = cards.flatMap(({ state }, index) => (state === "closed" ? [index + 1] : []));
    const card = closed[(lastTurn?.number ?? 0) % closed.length];
    if (card === undefined) throw new Error("There is no closed card left");
    return { kind: "open", card };
  },
  commands: fc.integer({ min: 1, max: 16 }).map((card) => ({ kind: "open", card })),
});
