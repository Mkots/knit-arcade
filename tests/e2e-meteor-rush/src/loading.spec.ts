import { expect, test } from "@playwright/test";

import { openInStandIn } from "./host-stand-in.ts";

// [test:meteor-rush/fr-018-loading#1]
test("The game says that it is loading until the first state arrives", async ({ page }) => {
  const { game, show, emit } = await openInStandIn(page, {
    onReady: ({ emit: send }) =>
      send("play.started", { mode: "demo", resumed: false, remainingMs: 870_000 }),
  });
  const loading = game.getByRole("heading", { name: "Loading…" });
  await expect(loading).toBeVisible();
  await expect(game.getByRole("definition")).toHaveCount(0);
  // The controls are explained in the meantime.
  await expect(game.getByRole("heading", { name: "How to play" })).toBeVisible();
  await emit("preferences.changed", {
    locale: "en",
    theme: "light",
    sound: false,
    reducedMotion: false,
  });
  await expect(loading).toBeVisible();

  await show({ step: 3 });
  await expect(loading).toBeHidden();
  await expect(game.getByRole("definition")).toHaveText(["3", "120 s", "0"]);
});
