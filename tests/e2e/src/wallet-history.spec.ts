import { randomUUID } from "node:crypto";

import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import {
  changeWallet,
  describeEntry,
  describeSession,
  describeStitches,
} from "@knit-arcade/browser/ledger";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open } from "@knit-arcade/browser/shell";

import { forgetTournaments, storeTournament } from "./tournament-data.ts";

const REASON = "Payout was lost in the incident of 4 January";

test.afterEach(async () => {
  await calm();
  await forgetTournaments();
});

// [test:wallet/fr-014#1]
test("An entry has kind, name, signed amount, balance and time, and a correction names no administrator", async ({
  page,
}) => {
  const email = await registerPlayer(page);
  const tournamentId = await storeTournament({ name: "Winter Weekend" });
  await changeWallet(email, async (wallet, tx, accountId) => {
    await wallet.post(tx, describeSession(accountId, 50, "yarn-chase"));
    await wallet.post(tx, describeSession(accountId, -54, "yarn-chase"));
    await wallet.post(tx, describeEntry(accountId, tournamentId));
    await wallet.post(tx, describeStitches(accountId, 320));
    await wallet.adjustBalance(tx, {
      accountId,
      currency: "beads",
      amount: -1,
      reason: REASON,
      key: `admin:${randomUUID()}`,
      actor: { administratorId: accountId },
    });
  });
  const answers: string[] = [];
  page.on("response", async (response) => {
    if (response.url().includes("/v1/wallet/transactions")) answers.push(await response.text());
  });
  await open(page, "/wallet");
  const history = page.getByRole("region", { name: "History" });
  const entries = history.getByRole("list").last().getByRole("listitem");
  await expect(entries).toHaveCount(6);
  for (const [index, texts] of [
    ["Correction by the arcade", "−1 bead", "1 bead spent", "Then you had 903 beads"],
    ["Reward", "+320 stitches", "320 stitches received", "Then you had 320 stitches"],
    ["Entry to a tournament", "Winter Weekend", "−100 beads", "Then you had 904 beads"],
    [
      "Payout of a game",
      "Yarn Chase",
      "+54 beads",
      "54 beads received",
      "Then you had 1,004 beads",
    ],
    ["Stake for a game", "Yarn Chase", "−50 beads", "50 beads spent", "Then you had 950 beads"],
    ["Starting balance", "+1,000 beads", "1,000 beads received", "Then you had 1,000 beads"],
  ].entries()) {
    for (const text of texts) await expect(entries.nth(index)).toContainText(text);
    await expect(entries.nth(index).locator("time")).toHaveAttribute("datetime", /^2\d{3}-.*Z$/);
  }
  await expect(history).not.toContainText(REASON);
  expect(answers.join("")).not.toMatch(/incident|administrator/);

  await history.getByRole("link", { name: "Stitches" }).click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("Reward");
});

test("A filter without any entry says so, and keeps the way back", async ({ page }) => {
  await registerPlayer(page);
  await open(page, "/wallet?currency=stitches");
  const history = page.getByRole("region", { name: "History" });
  await expect(history).toContainText("There is nothing here yet.");
  await expect(history.getByRole("link", { name: "Stitches" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await history.getByRole("link", { name: "Everything" }).click();
  await expect(history).toContainText("Starting balance");
});

test("A further page that cannot be read costs nothing of what is shown", async ({ page }) => {
  const email = await registerPlayer(page);
  await changeWallet(email, async (wallet, tx, accountId) => {
    for (let count = 0; count < 20; count += 1) {
      await wallet.post(tx, describeStitches(accountId, 1));
    }
  });
  await open(page, "/wallet");
  const history = page.getByRole("region", { name: "History" });
  const entries = history.getByRole("list").last().getByRole("listitem");
  await expect(entries).toHaveCount(20);
  await disturb("/v1/wallet/transactions", "fail");
  await history.getByRole("button", { name: "Show more" }).click();
  await expect(history.getByRole("alert")).toBeVisible();
  await expect(entries).toHaveCount(20);
  await calm();
  await history.getByRole("button", { name: "Show more" }).click();
  await expect(entries).toHaveCount(21);
  await expect(entries.last()).toContainText("Starting balance");
});
