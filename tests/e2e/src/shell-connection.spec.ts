import { open, PARTS } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

import { answer, content, retry, section } from "./sections.ts";

const message = (page: Page) => page.getByRole("status").filter({ hasText: "connection is lost" });
const action = (page: Page) => page.getByRole("button", { name: "Send an action" });

/** The actions that left the browser. */
function countActions(page: Page): () => number {
  let sent = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/test/data")) sent += 1;
  });
  return () => sent;
}

// [test:app-shell/fr-014#1]
test("The connection is lost, the content stays, and the message disappears afterwards", async ({
  page,
  context,
}) => {
  const countSent = countActions(page);
  await answer(page, "first", (route) => route.abort());
  await open(page, PARTS);
  await expect(retry(page, "first")).toBeVisible();
  await expect(section(page, "second")).toContainText("1,250");
  await expect(message(page)).toHaveCount(0);

  await context.setOffline(true);
  await expect(message(page)).toBeVisible();
  await expect(section(page, "second")).toContainText("1,250");
  await expect(action(page)).toBeDisabled();
  await expect(action(page)).toHaveAccessibleDescription(/connection is lost/);
  await action(page).click({ force: true });
  // A button that needs no backend still works.
  await expect(page.getByRole("button", { name: "Show a notice" })).toBeEnabled();

  await answer(page, "first", content(7));
  await context.setOffline(false);
  await expect(message(page)).toHaveCount(0);
  await expect(section(page, "first").getByText("7")).toBeVisible();
  await expect(action(page)).toBeEnabled();
  expect(countSent()).toBe(0);
});

// [test:app-shell/fr-014-action#1]
test("The connection is lost after an action was sent and returns 5 seconds later", async ({
  page,
  context,
}) => {
  await page.clock.install();
  const countSent = countActions(page);
  await answer(page, "first", (route) => route.abort());
  // The action is on its way when the connection breaks, so it gets no answer.
  const { promise: lost, resolve: lose } = Promise.withResolvers<void>();
  await page.route("**/test/data", async (route) => {
    await lost;
    await route.abort("internetdisconnected");
  });
  await open(page, PARTS);
  await expect(retry(page, "first")).toBeVisible();
  await action(page).click();
  await expect.poll(countSent).toBe(1);

  await context.setOffline(true);
  lose();
  await expect(message(page)).toBeVisible();
  await page.clock.runFor(5000);
  await answer(page, "first", content(7));
  await context.setOffline(false);
  await expect(section(page, "first").getByText("7")).toBeVisible();
  await page.clock.runFor(60_000);
  expect(countSent()).toBe(1);
});
