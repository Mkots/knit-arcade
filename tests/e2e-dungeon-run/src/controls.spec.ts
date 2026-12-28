import { expect, type Locator, test } from "@playwright/test";

import { type Host, openRun } from "./game-page.ts";
import { VIEW, waitOn } from "./views.ts";

const LEAST_SIZE = 44;
const DIRECTIONS = ["up", "right", "down", "left"] as const;
const WAIT = { kind: "wait" };
const EVERYTHING = [...DIRECTIONS.map((direction) => ({ kind: "move", direction })), WAIT];

/** Every command is a turn in which nothing happens. */
const answer = (_: unknown, host: Host): Promise<void> =>
  host.show(waitOn(VIEW, host.commands().length));

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (box === null) throw new Error("A part is not visible");
  return box;
}

// [test:dungeon-run/fr-013#1]
test.describe("Every action works with keys, pointer and buttons", () => {
  for (const [name, keys] of [
    ["the arrow keys", ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "Space"]],
    ["W, A, S and D", ["w", "d", "s", "a", "Space"]],
  ] as const) {
    test(`with ${name}`, async ({ page }) => {
      const host = await openRun(page, { onCommand: answer });
      const turns = host.game.locator("[data-field=turns] dd");
      for (const [index, key] of keys.entries()) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
        await page.keyboard.press(key);
        // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
        await expect(turns).toHaveText(String(VIEW.turnsLeft - index - 1));
      }
      expect(host.commands()).toEqual(EVERYTHING);
    });
  }

  test("with a click on a neighbouring cell or on the hero", async ({ page }) => {
    const host = await openRun(page, { onCommand: answer });
    const floor = host.game.locator(".floor");
    const { width } = await boxOf(floor);
    const cell = width / 7;
    expect(cell).toBeGreaterThanOrEqual(LEAST_SIZE);
    const turns = host.game.locator("[data-field=turns] dd");
    const cells = [
      [3, 2],
      [4, 3],
      [3, 4],
      [2, 3],
      [3, 3],
    ] as const;
    for (const [index, [x, y]] of cells.entries()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
      await floor.click({ position: { x: (x + 0.5) * cell, y: (y + 0.5) * cell } });
      // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
      await expect(turns).toHaveText(String(VIEW.turnsLeft - index - 1));
    }
    expect(host.commands()).toEqual(EVERYTHING);

    await floor.click({ position: { x: cell / 2, y: cell / 2 } });
    await expect(host.game.getByText("Choose a cell next to the hero.")).toBeVisible();
    expect(host.commands()).toHaveLength(EVERYTHING.length);
  });

  test("with five buttons that are large enough", async ({ page }) => {
    const host = await openRun(page, { onCommand: answer });
    const buttons = host.game
      .getByRole("group", { name: "What the hero does" })
      .getByRole("button");
    await expect(buttons).toHaveCount(5);
    for (const button of await buttons.all()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one button after the other
      const { width, height } = await boxOf(button);
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(LEAST_SIZE);
    }
    const turns = host.game.locator("[data-field=turns] dd");
    for (const [index, name] of ["Up", "Right", "Down", "Left", "Wait"].entries()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
      await host.game.getByRole("button", { name, exact: true }).click();
      // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
      await expect(turns).toHaveText(String(VIEW.turnsLeft - index - 1));
    }
    expect(host.commands()).toEqual(EVERYTHING);
  });

  test("and input before the answer is dropped", async ({ page }) => {
    const host = await openRun(page);
    await page.keyboard.press("ArrowUp");
    await host.game.getByRole("button", { name: "Down", exact: true }).click();
    await page.keyboard.press("Space");
    await expect.poll(host.commands).toHaveLength(1);
    await host.emit("play.command_handled", { lastSeq: 1, refused: "blocked" });
    await expect(host.game.getByText("There is a wall. Choose another way.")).toBeVisible();
    await page.keyboard.press("Space");
    await expect.poll(host.commands).toEqual([{ kind: "move", direction: "up" }, WAIT]);
  });
});
