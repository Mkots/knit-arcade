import type { Locator, Page, Route } from "@playwright/test";

type SectionId = "first" | "second";

export const section = (page: Page, id: SectionId): Locator =>
  page.getByRole("region", { name: id === "first" ? "First section" : "Second section" });

export const retry = (page: Page, id: SectionId): Locator =>
  section(page, id).getByRole("button", { name: "Try again" });

/** Answers the requests of one section in place of the backend. */
export async function answer(
  page: Page,
  id: SectionId,
  respond: (route: Route) => Promise<void>,
): Promise<void> {
  await page.unroute(`**/test/data?section=${id}`);
  await page.route(`**/test/data?section=${id}`, respond);
}

export const content =
  (...stitches: number[]) =>
  (route: Route): Promise<void> =>
    route.fulfill({ json: { stitches } });

export const failure =
  (status: number, code: string) =>
  (route: Route): Promise<void> =>
    route.fulfill({
      status,
      json: { error: { code, message: "relation stitches is missing", requestId: "request-7" } },
    });
