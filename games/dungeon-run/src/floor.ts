import type { Command, Direction, Position, View } from "@knit-arcade/dungeon-run-server/messages";

import { isSame, STEPS } from "./description.ts";
import { element } from "./elements.ts";
import type { Part } from "./model.ts";
import { createScene, type Scene } from "./scene.ts";

const SIZE = 7;
const DIRECTIONS: readonly Direction[] = ["up", "right", "down", "left"];

export interface Floor extends Part {
  /** False if the browser cannot draw. */
  readonly isPictured: boolean;
  /** The hero runs against something. */
  readonly bump: (direction: Direction) => void;
}

interface FloorActions {
  readonly choose: (command: Command) => void;
  /** Somebody chose a cell that the hero does not reach in one turn. */
  readonly chooseFar: () => void;
}

/** The picture of the floor. Assistive technology gets the words instead, which say more than a picture. */
export async function createFloor({ choose, chooseFar }: FloorActions): Promise<Floor> {
  const frame = element("div", { class: "floor", "aria-hidden": "true" });
  // Without a picture, the game is played with words and buttons.
  const scene: Scene | undefined = await createScene(frame).catch(() => undefined);
  let view: View | undefined;

  frame.addEventListener("click", ({ clientX, clientY }) => {
    if (view === undefined) return;
    const { left, top, width } = frame.getBoundingClientRect();
    const toCell = (distance: number): number => Math.floor((distance / width) * SIZE);
    const command = toCommand(view.hero, { x: toCell(clientX - left), y: toCell(clientY - top) });
    if (command === undefined) chooseFar();
    else choose(command);
  });

  return {
    element: frame,
    isPictured: scene !== undefined,
    bump: (direction) => scene?.bump(direction),
    show: ({ state, journal, preferences: { theme, reducedMotion } }) => {
      frame.hidden = scene === undefined;
      ({ view } = state);
      if (view === undefined) return;
      scene?.show(view, { colour: journal.heroColour, theme, isMoving: !reducedMotion });
    },
  };
}

function toCommand(hero: Position, cell: Position): Command | undefined {
  if (isSame(hero, cell)) return { kind: "wait" };
  const direction = DIRECTIONS.find((candidate) => {
    const { x, y } = STEPS[candidate];
    return isSame({ x: hero.x + x, y: hero.y + y }, cell);
  });
  return direction && { kind: "move", direction };
}
