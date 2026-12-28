import { expect, type FrameLocator, type Page } from "@playwright/test";

import { cardOf } from "./host-stand-in.ts";

const CARDS = Array.from({ length: 16 }, (_, index) => index + 1);
const COLUMNS = 4;

type Open = (card: number) => Promise<void>;

/** Opens cards like somebody who listens to their names and forgets nothing, until all pairs are found. */
export async function findAllPairs(
  game: FrameLocator,
  open: Open,
  known = new Map<number, string>(),
): Promise<void> {
  const found = new Set<number>();
  const partnerOf = (card: number): number | undefined =>
    CARDS.find((other) => other !== card && !found.has(other) && isPair(other, card));
  const isPair = (one: number, other: number): boolean =>
    known.has(one) && known.get(one) === known.get(other);
  const unknown = (): number => {
    const card = CARDS.find((candidate) => !known.has(candidate));
    if (card === undefined) throw new Error("Every card is known, and still a pair is missing");
    return card;
  };
  const look = async (card: number): Promise<void> => {
    await open(card);
    known.set(card, (await readCard(game, card)).motif);
  };

  /* oxlint-disable eslint/no-await-in-loop -- one card after the other */
  for (const card of CARDS)
    if ((await cardOf(game, card).getAttribute("aria-label"))?.endsWith(", found")) found.add(card);
  while (found.size < CARDS.length) {
    const first =
      CARDS.find((card) => !found.has(card) && partnerOf(card) !== undefined) ?? unknown();
    await look(first);
    const second = partnerOf(first) ?? unknown();
    await look(second);
    if (isPair(first, second)) found.add(first).add(second);
  }
  /* oxlint-enable eslint/no-await-in-loop */
}

async function readCard(
  game: FrameLocator,
  card: number,
): Promise<{ readonly motif: string; readonly isFound: boolean }> {
  const button = cardOf(game, card);
  await expect(button).toHaveAccessibleName(/, (open|found)$/);
  const name = (await button.getAttribute("aria-label")) ?? "";
  return { motif: name.replace(/^.*: (.*), \w+$/, "$1"), isFound: name.endsWith(", found") };
}

/** Looks at every card, two at a time, and then opens wrong pairs until no mismatch is left. Returns what the cards show. */
export async function useUpMismatches(game: FrameLocator): Promise<Map<number, string>> {
  const known = new Map<number, string>();
  const found = new Set<number>();
  /* oxlint-disable eslint/no-await-in-loop -- one card after the other */
  for (let card = 1; card < CARDS.length; card += 2) {
    for (const one of [card, card + 1]) {
      await cardOf(game, one).click();
      known.set(one, (await readCard(game, one)).motif);
    }
    if ((await readCard(game, card)).isFound) found.add(card).add(card + 1);
  }
  // Of each pair the higher card, so that all of them are different. An open card cannot be selected, so the wrong pairs take turns.
  const [first = 0, second = 0, third = 0, fourth = 0] = CARDS.filter(
    (card) =>
      !found.has(card) &&
      CARDS.some((other) => other < card && known.get(other) === known.get(card)),
  );
  const mismatches = game.getByRole("definition").nth(1);
  for (let left = Number(await mismatches.innerText()); left > 0; left -= 1) {
    const [one, other] = left % 2 === 0 ? [first, second] : [third, fourth];
    await cardOf(game, one).click();
    await expect(cardOf(game, one)).toHaveAccessibleName(/, open$/);
    await cardOf(game, other).click();
    await expect(mismatches).toHaveText(String(left - 1));
  }
  /* oxlint-enable eslint/no-await-in-loop */
  return known;
}

/** Moves the focus from card to card with the arrow keys. The focus has to be on the first card. */
export function createKeyboardPlayer({ keyboard }: Page): Open {
  let position = 0;
  const press = async (key: string, times: number): Promise<void> => {
    for (let count = 0; count < times; count += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
      await keyboard.press(key);
    }
  };
  return async (card) => {
    const target = card - 1;
    const rows = Math.floor(target / COLUMNS) - Math.floor(position / COLUMNS);
    const columns = (target % COLUMNS) - (position % COLUMNS);
    await press(rows > 0 ? "ArrowDown" : "ArrowUp", Math.abs(rows));
    await press(columns > 0 ? "ArrowRight" : "ArrowLeft", Math.abs(columns));
    await keyboard.press(card % 2 === 0 ? "Enter" : "Space");
    position = target;
  };
}
