import { expect, test } from "@playwright/test";

const GAMES = ["memory-grid", "meteor-rush", "dungeon-run"];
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

test("the lobby has its games, and guests may keep it for a minute", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.headers()["cache-control"]).toBe("public, max-age=60");
  await expect(page.getByRole("region", { name: "Announcements" })).toBeVisible();
  await expect(page.getByRole("region", { name: "All games" })).toBeVisible();
});

test("the site map names pages that exist", async ({ request }) => {
  expect((await request.get("/live")).status()).toBe(200);
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const addresses = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    ([, address = ""]) => address,
  );
  expect(addresses).toContain("https://knit-arcade.win/");
  // The editorial pages are among them as soon as there are some.
  for (const address of addresses) {
    const page = await request.get(address);
    expect(page.status(), address).toBe(200);
    expect(page.headers()["x-robots-tag"], address).toBeUndefined();
  }
});

test("an embedded game connects to the platform", async ({ page }) => {
  await page.goto("/play/sandbox");
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Connected");
  const game = page.frameLocator('iframe[title="Game Sandbox"]');
  await game.getByRole("button", { name: "Ping the platform" }).click();
  await expect(game.getByRole("status")).toHaveText("The platform answered");
});

test("a page can start a demo on the server of the games", async ({ page }) => {
  await page.goto("/");
  const askFor = (game: string): Promise<string> =>
    page.evaluate(async (gameId) => {
      const { promise, resolve } = Promise.withResolvers<string>();
      const socket = new WebSocket("wss://play.knit-arcade.win/v1/play");
      const hello = { type: "hello", mode: "demo", gameId, clientVersion: "1.0.0" };
      socket.addEventListener("open", () => socket.send(JSON.stringify(hello)));
      socket.addEventListener("message", ({ data }) => resolve(String(data)));
      socket.addEventListener("close", ({ code }) => resolve(`closed with ${code}`));
      const answer = await promise;
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "exit" }));
      return answer;
    }, game);
  // Not every game has to be released. One that the server knows is enough.
  const answers = await Promise.all(GAMES.map(askFor));
  expect(answers.join("\n")).toContain('"type":"welcome"');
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
