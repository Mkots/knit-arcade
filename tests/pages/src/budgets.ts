import type { PageType } from "@knit-arcade/web/page-type";

export type Device = "phone" | "desktop";
export const DEVICES: readonly Device[] = ["phone", "desktop"];

/** What the scripts for the first view of a page may weigh, compressed, in bytes. */
export const SCRIPT_BUDGETS: Readonly<Record<PageType, number>> = {
  lobby: 200_000,
  game: 200_000,
  tournament: 200_000,
  editorial: 170_000,
  play: 220_000,
  player: 200_000,
};

interface PageBudget {
  /** Largest contentful paint in milliseconds. */
  readonly paint: Readonly<Record<Device, number>>;
  /** The score of Lighthouse for performance. */
  readonly performance: Readonly<Record<Device, number>>;
  /** Everything that a phone transfers on the first visit, in bytes. */
  readonly transfer: number;
}

const USUAL = { paint: { phone: 2500, desktop: 1500 }, performance: { phone: 85, desktop: 95 } };

export const PAGE_BUDGETS: Readonly<Record<PageType, PageBudget>> = {
  lobby: { ...USUAL, transfer: 900_000 },
  game: { ...USUAL, transfer: 800_000 },
  tournament: { ...USUAL, transfer: 600_000 },
  editorial: {
    paint: { phone: 2000, desktop: 1200 },
    performance: { phone: 90, desktop: 98 },
    transfer: 400_000,
  },
  play: { ...USUAL, performance: { phone: 80, desktop: 90 }, transfer: 600_000 },
  player: { ...USUAL, transfer: 600_000 },
};

/** Total blocking time in milliseconds. */
export const BLOCKING_BUDGET: Readonly<Record<Device, number>> = { phone: 200, desktop: 100 };
export const SHIFT_BUDGET = 0.1;
/** For accessibility, best practices and, on pages that may be indexed, search engines. */
export const SCORE_BUDGET = 95;
