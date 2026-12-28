import { expect, test } from "@playwright/test";

import { announcement, cardOf, openInStandIn } from "./host-stand-in.ts";
import {
  CONTINUED,
  FIRST_CARD,
  MISMATCH,
  OUT_OF_MISMATCHES,
  PAIR,
  START,
  withTime,
} from "./views.ts";

// [test:memory-grid/fr-017#1]
test("Every change is announced, and every card has a name", async ({ page }) => {
  const host = await openInStandIn(page, { mode: "paid" });
  const { game } = host;
  const said = announcement(game);
  await expect(said).toHaveRole("status");
  await expect(said).toContainText(
    "16 cards lie face down. 10 mismatches and 180 seconds are left.",
  );
  for (let card = 1; card <= START.cards.length; card += 1) {
    const position = `Row ${Math.ceil(card / 4)}, column ${((card - 1) % 4) + 1}`;
    await expect(cardOf(game, card)).toHaveAccessibleName(`${position}: face down`);
  }

  await host.show(FIRST_CARD);
  await expect(said).toContainText("Row 1, column 1: Sheep.");
  await host.show(MISMATCH);
  await expect(said).toContainText("Row 2, column 2: Hat. No match. 9 mismatches left.");
  await expect(cardOf(game, 6)).toHaveAccessibleName("Row 2, column 2: Hat, open");
  await host.show(PAIR);
  await expect(said).toContainText("A pair. 1 of 8 pairs found, 9 mismatches left.");
  await expect(cardOf(game, 6)).toHaveAccessibleName("Row 2, column 2: face down");
  await expect(cardOf(game, 2)).toHaveAccessibleName("Row 1, column 2: Ball of yarn, found");

  for (const seconds of [60, 30, 10]) {
    await host.show(withTime(PAIR, seconds + 1));
    await host.show(withTime(PAIR, seconds));
    await expect(said).toContainText(`${seconds} seconds left.`);
  }

  await host.emit("play.paused", { reason: "connection", remainingMs: 60_000 });
  await expect(said).toContainText("The connection is interrupted. The time stands still.");
  await host.emit("play.resumed", {});
  await host.show(withTime(PAIR, 10));
  await expect(said).toContainText("The game goes on. 1 of 8 pairs found, 9 mismatches");

  await host.show(OUT_OF_MISMATCHES);
  await host.emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 2 });
  await expect(said).toContainText(
    "Out of mismatches. Your score is 250. A continue gives you 3 more",
  );
  await expect(said).toContainText("You have 30 seconds to decide.");
  await host.show(CONTINUED);
  await expect(said).toContainText("The game goes on. 5 of 8 pairs found, 3 mismatches");
  await host.end("abandoned", 250);
  await expect(said).toContainText("The attempt was ended. Score 250.");
});
