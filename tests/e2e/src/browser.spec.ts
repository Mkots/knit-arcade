import { chooseBrowser } from "@knit-arcade/browser/browser";
import { expect, test } from "@playwright/test";

// [test:fast-verification/fr-004#1]
test("The tests use the installed Google Chrome, and CI accepts no other browser", () => {
  expect(chooseBrowser({ CI: "true" })).toEqual({ channel: "chrome" });
  expect(() => chooseBrowser({ CI: "true", CHROMIUM_PATH: "/other" })).toThrow("CHROMIUM_PATH");
  const { config, project } = test.info();
  expect(project.use).toMatchObject({ ...chooseBrowser(process.env) });
  expect(config.projects.map(({ name }) => name)).toEqual(["desktop", "phone"]);
  expect(config.projects.map(({ use }) => use.isMobile)).toEqual([false, true]);
});
