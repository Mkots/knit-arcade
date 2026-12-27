import { randomUUIDv7 } from "node:crypto";

import { requirePartOpen } from "@knit-arcade/api/administration";
import { Refusal } from "@knit-arcade/api/refusal";
import { type ArcadePart, switchesSchema } from "@knit-arcade/contracts";
import { sql } from "kysely";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  type Administration,
  describeAnswer,
  readAuditPage,
  startAdministration,
} from "./admin-support.ts";
import { createEmail, PASSWORD } from "./identity/start-identity.ts";
import { startPlatform } from "./platform-stand-ins.ts";
import { describePayout, describeStake } from "./wallet/fixture.ts";

const PARTS = ["registration", "paid_sessions", "tournament_entries", "shop", "exchange"] as const;
const REASON = "Wrong price shown since 09:00";

let platform: Administration;

beforeAll(async () => {
  platform = await startAdministration();
});
afterEach(async () => {
  await sql`truncate platform.part_switch`.execute(platform.database);
});
afterAll(async () => platform[Symbol.asyncDispose]());

const change = async (part: string, open: boolean) =>
  platform.callAs(["switches.change"]).command(`/switches/${part}`, { open, reason: REASON });
const readParts = async () =>
  switchesSchema.parse((await platform.callAs([]).get("/switches")).body).parts;

/** Starts something in a part as its module does: the question, the charge and the effect are one transaction. */
async function start(part: ArcadePart, accountId: string): Promise<string> {
  try {
    await platform.run(async (tx) => {
      await requirePartOpen(tx, part);
      await platform.wallet.post(tx, describeStake(accountId, 50));
    });
    return "started";
  } catch (error) {
    if (error instanceof Refusal) return error.code;
    throw error;
  }
}

const register = async () => {
  const { status, body } = await platform.identity.send("POST", "/v1/auth/register", {
    key: randomUUIDv7(),
    body: { email: createEmail(), password: PASSWORD },
  });
  return describeAnswer({ status, body });
};

describe("A part", () => {
  it("is on at the start", async () => {
    expect(await readParts()).toEqual(
      PARTS.map((part) => ({ part, open: true, changedAt: null, reason: null })),
    );
  });

  // [test:content-management/fr-018#1]
  it.each(PARTS)("%s refuses new actions as soon as it is off, without a charge", async (part) => {
    const { id } = await platform.createPlayer();
    const answer = await change(part, false);
    const state = { part, open: false, changedAt: platform.now().toISOString(), reason: REASON };
    expect(answer).toMatchObject({ status: 200, body: state });
    expect(await readParts()).toContainEqual(state);

    const others = PARTS.filter((other) => other !== part);
    expect(await start(part, id)).toBe("part_closed");
    expect(await platform.balances(id)).toMatchObject({ beads: 1000 });
    for (const other of others) expect(await start(other, id), other).toBe("started");
    expect(await register()).toBe(part === "registration" ? "503 part_closed" : "201");

    await change(part, true);
    expect(await start(part, id)).toBe("started");
    expect(await register()).toBe("201");
  });

  // [test:content-management/fr-018-running#1]
  it("lets a paid session that began before end with its payout", async () => {
    const { id } = await platform.createPlayer();
    expect(await start("paid_sessions", id)).toBe("started");
    await change("paid_sessions", false);
    expect(await start("paid_sessions", id)).toBe("part_closed");
    await platform.post(describePayout(id, 54));
    expect(await platform.balances(id)).toMatchObject({ beads: 1004 });
  });

  it("stays off after a restart", async () => {
    await change("shop", false);
    await using restarted = await startPlatform(platform.platformOptions);
    const isOpen = restarted.database.transaction().execute((tx) => requirePartOpen(tx, "shop"));
    await expect(isOpen).rejects.toMatchObject({ status: 503, code: "part_closed" });
  });

  it("keeps the time of its change if it is switched to the state that it has", async () => {
    await change("exchange", false);
    const changedAt = platform.now().toISOString();
    platform.advance(60_000);
    expect(await change("exchange", false)).toMatchObject({ status: 200, body: { changedAt } });
    expect(await change("shop", true)).toMatchObject({ status: 200, body: { changedAt: null } });
    const { entries } = await readAuditPage(platform, "?targetId=exchange");
    expect(entries.slice(0, 2)).toMatchObject([
      { action: "switch.change", reason: REASON, result: "done", details: { open: false } },
      { action: "switch.change", reason: REASON, result: "done", details: { open: false } },
    ]);
  });
});

it("Nobody switches a part that does not exist, or without the right", async () => {
  expect(describeAnswer(await change("chat", false))).toBe("404 not_found");
  const support = platform.callAs(["players.block"]);
  expect(describeAnswer(await support.command("/switches/shop", { open: false }))).toBe(
    "403 forbidden",
  );
  expect((await readParts()).every(({ open }) => open)).toBe(true);
  expect((await readAuditPage(platform, "?targetId=shop")).entries[0]).toMatchObject({
    action: "switch.change",
    result: "forbidden",
  });
});
