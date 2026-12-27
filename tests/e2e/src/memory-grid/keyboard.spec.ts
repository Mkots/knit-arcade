import { expect, test } from "@playwright/test";

import { cardOf, openInStandIn } from "./host-stand-in.ts";
import { FIRST_CARD, MISMATCH } from "./views.ts";

// [test:memory-grid/fr-016#1]
test("The board is played with arrow keys, Enter and Space", async ({ page }) => {
  const host = await openInStandIn(page);
  const { game } = host;
  const { keyboard } = page;
  await expect(cardOf(game, 1)).toBeVisible();
  await keyboard.press("Tab");
  await expect(cardOf(game, 1)).toBeFocused();
  await expect(cardOf(game, 1)).toHaveCSS("outline-style", "solid");

  // The focus stops at each edge.
  for (const [key, card] of [
    ["ArrowLeft", 1],
    ["ArrowUp", 1],
    ["ArrowRight", 2],
    ["ArrowDown", 6],
    ["ArrowRight", 7],
    ["ArrowRight", 8],
    ["ArrowRight", 8],
    ["ArrowDown", 12],
    ["ArrowDown", 16],
    ["ArrowDown", 16],
    ["ArrowLeft", 15],
    ["ArrowUp", 11],
    ["Home", 9],
    ["ArrowUp", 5],
    ["ArrowUp", 1],
  ] as const) {
    await keyboard.press(key);
    await expect(cardOf(game, card), `${key} to card ${card}`).toBeFocused();
  }

  await keyboard.press("Enter");
  await expect.poll(host.selections).toEqual([{ kind: "open", card: 1 }]);
  await host.show(FIRST_CARD);
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Sheep, open");
  await expect(cardOf(game, 1)).toBeFocused();

  await keyboard.press("ArrowDown");
  await keyboard.press("ArrowRight");
  await keyboard.press("Space");
  await expect.poll(host.selections).toHaveLength(2);
  expect(host.selections()[1]).toEqual({ kind: "open", card: 6 });
  await host.show(MISMATCH);
  await expect(cardOf(game, 6)).toHaveAccessibleName("Row 2, column 2: Hat, open");
  await expect(cardOf(game, 6)).toBeFocused();

  // The board is one stop of the Tab key, and remembers its card.
  await keyboard.press("Tab");
  await expect(game.getByText("Quests and achievements", { exact: true })).toBeFocused();
  await keyboard.press("Shift+Tab");
  await expect(cardOf(game, 6)).toBeFocused();
});
