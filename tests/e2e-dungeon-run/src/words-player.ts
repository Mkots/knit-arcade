import type { Command, Position, View } from "@knit-arcade/dungeon-run-server/messages";
import { expect, type FrameLocator } from "@playwright/test";

import { createListener } from "./rules.ts";
import { VIEW } from "./views.ts";

const SIDES: readonly (readonly [string, Position])[] = [
  ["Above", { x: 0, y: -1 }],
  ["Right", { x: 1, y: 0 }],
  ["Below", { x: 0, y: 1 }],
  ["Left", { x: -1, y: 0 }],
];
const NAMES = { up: "Up", right: "Right", down: "Down", left: "Left" } as const;

/** Decides with nothing but the texts of the page, and presses only its buttons. */
export async function playByWords(
  game: FrameLocator,
  decide: (view: View) => Command = createListener(),
): Promise<number> {
  const hero = game.getByText("Your hero:");
  const turns = game.locator("[data-field=turns] dd");
  // A hero without health stays on the page while a continue is offered.
  const isAlive = async (): Promise<boolean> =>
    (await hero.isVisible()) &&
    (await game.locator("[data-field=health] dd").textContent())?.startsWith("0") === false;
  let presses = 0;
  await expect(hero).toBeVisible();
  /* oxlint-disable eslint/no-await-in-loop -- one turn after the other */
  while (await isAlive()) {
    const before = await turns.innerText();
    const name = nameOf(decide(await readFloor(game)));
    await game.getByRole("button", { name, exact: true }).click();
    presses += 1;
    // After the last turn, the end screen is shown instead.
    const next = async (): Promise<string | null> =>
      (await hero.isVisible()) ? turns.textContent() : "over";
    await expect.poll(next, { intervals: [50] }).not.toBe(before);
  }
  /* oxlint-enable eslint/no-await-in-loop */
  return presses;
}

/** Lets the monsters come and does nothing against them. Where none can come, the hero walks on for a while. */
export async function loseByWords(game: FrameLocator): Promise<void> {
  const WAITING = 25;
  const WALKING = 15;
  const listen = createListener();
  let turn = -1;
  await playByWords(game, (view) => {
    turn += 1;
    const command = listen(view);
    return turn % (WAITING + WALKING) < WAITING ? { kind: "wait" } : command;
  });
}

function nameOf(command: Command): string {
  return command.kind === "wait" ? "Wait" : NAMES[command.direction];
}

async function readFloor(game: FrameLocator): Promise<View> {
  const lines = await game.locator(".words li").allInnerTexts();
  const floor = Number.parseInt(await game.locator("[data-field=floor] dd").innerText(), 10);
  const health = Number.parseInt(await game.locator("[data-field=health] dd").innerText(), 10);
  const [first = "", ...others] = lines;
  const [, row, column] = /row (\d), column (\d)/.exec(first) ?? [];
  const hero = { x: Number(column) - 1, y: Number(row) - 1 };
  const isWall = (side: string): boolean => others.includes(`${side}: wall`);
  const find = (name: string): Position => {
    const line = others.findLast((text) => text.startsWith(name));
    if (line === undefined) throw new Error(`Nothing is said about ${name}`);
    return follow(hero, line);
  };
  const isOpen = others.some((line) => line.startsWith("Open chest: "));
  return {
    ...VIEW,
    floor,
    health,
    hero,
    walls: SIDES.filter(([side]) => isWall(side)).map(([, { x, y }]) => ({
      x: hero.x + x,
      y: hero.y + y,
    })),
    stairs: find("Staircase: "),
    chest: find(isOpen ? "Open chest: " : "Chest: "),
    chestOpen: isOpen,
    monsters: others.flatMap((line, index) => {
      const match = /^(Moth|Button beetle), (\d) health, (acts|rests) next turn: /.exec(line);
      if (match === null) return [];
      const [, kind, left, acts] = match;
      return {
        number: index,
        kind: kind === "Moth" ? ("moth" as const) : ("beetle" as const),
        at: follow(hero, line),
        health: Number(left),
        actsNext: acts === "acts",
      };
    }),
  };
}

/** The cell at the end of a way such as `Chest: 3 left, 1 down`. */
function follow({ x, y }: Position, line: string): Position {
  const way = line.slice(line.lastIndexOf(": "));
  const steps = (side: string): number => Number(new RegExp(`(\\d) ${side}`).exec(way)?.[1] ?? 0);
  return { x: x + steps("right") - steps("left"), y: y + steps("down") - steps("up") };
}
