import { expect, test } from "@playwright/test";

const SANDBOX = "https://sandbox.knit-arcade.win";

test("the start page tells that the platform is ready", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("status")).toHaveText("The workshop is open");
});

test("the start page only names files that exist", async ({ request }) => {
  // As the server sends it. In a browser, the application repairs a wrong name after a moment.
  const page = await (await request.get("/")).text();
  const files = new Set(page.match(/\/assets\/[\w.-]+/g));
  expect([...files].some((file) => file.endsWith(".css"))).toBe(true);
  for (const file of files) expect((await request.get(file)).status(), file).toBe(200);
});

test("an embedded game connects to the platform", async ({ page }) => {
  await page.goto("/play/sandbox");
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Connected");
  const game = page.frameLocator('iframe[title="Game Sandbox"]');
  await game.getByRole("button", { name: "Ping the platform" }).click();
  await expect(game.getByRole("status")).toHaveText("The platform answered");
});

for (const { name, address, ready, project } of [
  { name: "web application", address: "/", ready: "The workshop is open", project: 1 },
  // On its own page, the sandbox has no platform to talk to.
  { name: "game sandbox", address: `${SANDBOX}/`, ready: /./, project: 3 },
]) {
  test(`the error tracking accepts an error of the ${name}`, async ({ page }) => {
    await page.goto(address, { waitUntil: "networkidle" });
    await expect(page.getByRole("main").getByRole("status")).toHaveText(ready);
    const answer = page.waitForResponse((response) =>
      response.url().startsWith(`https://errors.knit-arcade.win/api/${project}/envelope/`),
    );
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error("Check of production. Nothing is wrong");
      });
    });
    expect((await answer).status()).toBe(200);
  });
}
