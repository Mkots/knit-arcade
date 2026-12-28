import { WEB } from "@knit-arcade/browser/addresses";
import { storePreferences } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

const LIGHT = "rgb(251, 244, 230)";
const DARK = "rgb(33, 25, 19)";

/** Only the document, its styles and the script in the head can act, as before the first frame. */
async function blockApplication(page: Page): Promise<void> {
  await page.route(/\.js(?:$|\?)/, (route) => route.abort());
}

const readBackground = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

// [test:app-shell/fr-003#1]
test.describe("The first painted frame has the theme of the device or the chosen one", () => {
  for (const { device, choice, expected } of [
    { device: "light", choice: undefined, expected: LIGHT },
    { device: "dark", choice: undefined, expected: DARK },
    { device: "dark", choice: "system", expected: DARK },
    { device: "dark", choice: "light", expected: LIGHT },
    { device: "light", choice: "dark", expected: DARK },
  ] as const) {
    test(`on a ${device} device with the choice ${choice ?? "missing"}`, async ({ page }) => {
      await blockApplication(page);
      await page.emulateMedia({ colorScheme: device });
      if (choice !== undefined) await storePreferences(page, { theme: choice });
      await page.goto("/");
      expect(await readBackground(page)).toBe(expected);
    });
  }
});

/** The data of the router has the instant at which it was loaded. Everything else has to be equal. */
const withoutInstants = (body: string): string => body.replaceAll(/\bu:\d{13}\b/g, "u:0");

// [test:app-shell/fr-003-shared#1]
test("A cache answers a guest with the dark theme with a page kept from a guest with the light theme", async ({
  page,
  request,
}) => {
  const read = async (theme: string): Promise<string> => {
    const preferences = encodeURIComponent(JSON.stringify({ v: 1, theme, sidebar: "collapsed" }));
    const response = await request.get("/settings", {
      headers: { cookie: `knit_preferences=${preferences}` },
    });
    expect(response.headers()["set-cookie"]).toBeUndefined();
    return response.text();
  };
  const kept = await read("light");
  expect(withoutInstants(await read("dark"))).toBe(withoutInstants(kept));

  await blockApplication(page);
  await page.route(`${WEB}/settings`, (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: kept }),
  );
  await storePreferences(page, { theme: "dark" });
  await page.goto("/settings");
  expect(await readBackground(page)).toBe(DARK);
});
