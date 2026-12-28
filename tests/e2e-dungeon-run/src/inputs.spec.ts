import type { Command } from "@knit-arcade/dungeon-run-server/messages";
import { expect, type FrameLocator, type Page, test } from "@playwright/test";

import { openGame, WITHOUT_PICTURES } from "./game-page.ts";
import { createRules, planRun } from "./rules.ts";
import { playByWords } from "./words-player.ts";

const RUN = planRun();
const KEYS = { up: "ArrowUp", right: "ArrowRight", down: "ArrowDown", left: "ArrowLeft" } as const;
const STEPS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] } as const;

interface Input {
  readonly start: () => Promise<void>;
  readonly act: (command: Command) => Promise<void>;
}

/** Does one action after the other, each one after the answer to the last. */
async function playRun(page: Page, createInput: (game: FrameLocator) => Input): Promise<void> {
  const host = await openGame(page, createRules());
  const { game } = host;
  const { start, act } = createInput(game);
  await start();
  const turns = game.locator("[data-field=turns] dd");
  for (const [index, command] of RUN.commands.entries()) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
    await expect(turns).toHaveText(String(300 - index));
    // oxlint-disable-next-line eslint/no-await-in-loop -- one turn after the other
    await act(command);
  }
  await expectResult(game);
  expect(host.commands()).toEqual(RUN.commands);
}

async function expectResult(game: FrameLocator): Promise<void> {
  await expect(game.getByRole("heading", { name: "You made it!" })).toBeVisible();
  await expect(game.getByRole("row").last()).toHaveText(`Score${RUN.score}`);
}

/** Points at the cell of the floor that means this command. The words say where the hero is. */
async function findCell(
  game: FrameLocator,
  command: Command,
): Promise<{ readonly position: { readonly x: number; readonly y: number } }> {
  const text = (await game.locator(".words li").first().textContent()) ?? "";
  const [, row, column] = /row (\d), column (\d)/.exec(text) ?? [];
  const cell = ((await game.locator(".floor").boundingBox())?.width ?? 0) / 7;
  const [x, y] = command.kind === "wait" ? [0, 0] : STEPS[command.direction];
  return { position: { x: (Number(column) + x - 0.5) * cell, y: (Number(row) + y - 0.5) * cell } };
}

// [test:dungeon-run/sc-002#1]
test.describe("The same run is finished with the same result", () => {
  test.setTimeout(240_000);

  test("A run is finished with the keyboard only", { tag: "@desktop" }, async ({ page }) => {
    await playRun(page, (game) => ({
      start: async () => {
        const button = game.getByRole("button", { name: "Start the run" });
        await expect(async () => {
          await page.keyboard.press("Tab");
          await expect(button).toBeFocused({ timeout: 100 });
        }).toPass();
        await page.keyboard.press("Enter");
      },
      act: (command) =>
        page.keyboard.press(command.kind === "wait" ? "Space" : KEYS[command.direction]),
    }));
  });

  test("by mouse only", { tag: "@desktop" }, async ({ page }) => {
    await playRun(page, (game) => ({
      start: () => game.getByRole("button", { name: "Start the run" }).click(),
      act: async (command) => game.locator(".floor").click(await findCell(game, command)),
    }));
  });

  test.describe("on a screen for fingers", () => {
    test.use({ hasTouch: true });

    test("by touch only", { tag: "@phone" }, async ({ page }) => {
      await playRun(page, (game) => ({
        start: () => game.getByRole("button", { name: "Start the run" }).tap(),
        act: async (command) => game.locator(".floor").tap(await findCell(game, command)),
      }));
    });
  });

  test("by texts and buttons only", { tag: "@phone" }, async ({ page }) => {
    await page.addInitScript(WITHOUT_PICTURES);
    const host = await openGame(page, createRules());
    await host.game.getByRole("button", { name: "Start the run" }).click();
    expect(await playByWords(host.game)).toBe(RUN.commands.length);
    await expectResult(host.game);
    expect(host.commands()).toEqual(RUN.commands);
  });
});
