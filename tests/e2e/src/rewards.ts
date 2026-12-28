import { expect } from "@knit-arcade/browser/player";
import { navigation } from "@knit-arcade/browser/shell";
import {
  type Boosters,
  boostersSchema,
  type Calendar,
  type CalendarDay,
  calendarSchema,
} from "@knit-arcade/contracts";
import type { Locator, Page } from "@playwright/test";

export const CALENDAR = "**/api/v1/calendar?*";
const BOOSTERS = "**/api/v1/boosters";
export const CLAIM = "**/api/v1/calendar/*/claim";
export const BUY_BACK = "**/api/v1/calendar/*/buy-back";

const NOW = "2027-01-10T09:30:00.000Z";
const BOOSTER_DAYS: Readonly<Record<number, "xp" | "loyalty">> = {
  7: "xp",
  14: "loyalty",
  21: "xp",
  28: "loyalty",
};

/** The state of a day of a player who registered on the 3rd, claimed the 4th and bought back the 5th. */
function describeState(day: number, today: number): CalendarDay["state"] {
  if (day < 3) return "before_registration";
  if (day === 4) return "claimed";
  if (day === 5) return "bought_back";
  if (day === today) return "available";
  return day < today ? "missed" : "upcoming";
}

function describeDay(day: number, today: number): CalendarDay {
  const booster = BOOSTER_DAYS[day] ?? null;
  const stitches = 40 + 4 * day;
  const state = describeState(day, today);
  return {
    day: `2027-01-${String(day).padStart(2, "0")}`,
    reward: { stitches, booster },
    state,
    price: state === "missed" ? 2 * stitches + (booster === null ? 0 : 200) : null,
    text: null,
    picture: null,
  };
}

type Changes = Partial<Omit<Calendar, "days" | "today">> & {
  readonly today?: number;
  /** Changes of single days, by their number. */
  readonly days?: Readonly<Record<number, Partial<CalendarDay>>>;
};

/** An answer of the platform for January 2027, by default on the 10th. The contract checks it, so it cannot drift. */
export function describeCalendar({ today = 10, days = {}, ...change }: Changes = {}): Calendar {
  return calendarSchema.strict().parse({
    now: NOW.replace("-10T", `-${String(today).padStart(2, "0")}T`),
    month: "2027-01",
    today: `2027-01-${String(today).padStart(2, "0")}`,
    dayEndsAt: `2027-01-${String(today + 1).padStart(2, "0")}T00:00:00.000Z`,
    monthEndsAt: "2027-02-01T00:00:00.000Z",
    stitchBalance: 400,
    theme: null,
    days: Array.from({ length: 31 }, (_, index) =>
      Object.assign(describeDay(index + 1, today), days[index + 1]),
    ),
    ...change,
  });
}

export function describeBoosters(change: Partial<Boosters> = {}): Boosters {
  return boostersSchema
    .strict()
    .parse({ now: NOW, permille: 1500, xp: null, loyalty: null, ...change });
}

/** Answers in place of the platform with whatever the function returns at the time of the request. */
export async function answerCalendar(page: Page, read: () => Calendar): Promise<void> {
  await page.route(CALENDAR, (route) => route.fulfill({ json: read() }));
}

export async function answerBoosters(page: Page, read: () => Boosters): Promise<void> {
  await page.route(BOOSTERS, (route) => route.fulfill({ json: read() }));
}

export const describeRefusal = (status: number, code: string) => ({
  status,
  json: { error: { code, message: "Refused", requestId: "test" } },
});

/** Follows the navigation, so that the browser asks for the answers itself, which a test can replace. */
export async function goToRewards(page: Page): Promise<void> {
  await expect(page.locator('html[style*="scroll-padding"]')).toBeAttached();
  await navigation(page).getByRole("link", { name: "Rewards" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rewards");
}

export const calendar = (page: Page, title = "The pocket calendar"): Locator =>
  page.getByRole("region", { name: title });

/** The card of a day such as "January 5". */
export const dayCard = (page: Page, name: string): Locator =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

export const notice = (page: Page, text: string): Locator =>
  page.getByRole("status").filter({ hasText: text });
