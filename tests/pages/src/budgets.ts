import type { PageType } from "@knit-arcade/web/page-type";

/** What the scripts for the first view of a page may weigh, compressed, in bytes. */
export const SCRIPT_BUDGETS: Readonly<Record<PageType, number>> = {
  lobby: 200_000,
  game: 200_000,
  tournament: 200_000,
  editorial: 170_000,
  play: 220_000,
  player: 200_000,
};
