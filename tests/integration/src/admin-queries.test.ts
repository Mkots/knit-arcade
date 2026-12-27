import { randomUUID, randomUUIDv7 } from "node:crypto";

import type { AdminOperations } from "@knit-arcade/api/administration";
import {
  adminSessionsSchema,
  adminTransactionsSchema,
  foundPlayerSchema,
  type Permission,
} from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Administration,
  describeAnswer,
  readAuditPage,
  startAdministration,
} from "./admin-support.ts";
import { readError } from "./platform-stand-ins.ts";
import {
  describeExchange,
  describePayout,
  describeStake,
  describeStitches,
} from "./wallet/fixture.ts";

let platform: Administration;
const DAY_MS = 86_400_000;

/** Stands for the paid sessions, which have tests of their own: 60 of one player, all charged at the same instant. */
const busyPlayer = randomUUIDv7();
const sessions = Array.from({ length: 60 }, (_, index) => ({
  id: randomUUIDv7(),
  gameId: index === 0 ? "dungeon-run" : "meteor-rush",
  tournamentId: null,
  state: "settled",
  stake: 50,
  continuesPaid: 1,
  continuesApplied: 1,
  chargedAt: "2027-01-20T08:00:00.000Z",
  startedAt: "2027-01-20T08:00:02.000Z",
  endedAt: "2027-01-20T08:02:10.000Z",
  outcome: "completed",
  score: 1728,
  performance: 720,
  payout: 54,
  refund: null,
  failure: null,
}));
const sessionsForAdmin: AdminOperations["sessionsForAdmin"] = (_tx, search) => {
  const { accountId, gameId, from, to, after } = search;
  if (accountId !== busyPlayer) return Promise.resolve({ status: "refused", code: "not_found" });
  const isInRange = (from ?? "2027-01-20") <= "2027-01-20" && (to ?? "2027-01-20") >= "2027-01-20";
  const found = sessions.filter(
    (session) => isInRange && (gameId === undefined || session.gameId === gameId),
  );
  const start = after === undefined ? 0 : found.findIndex(({ id }) => id === after) + 1;
  const entries = found.slice(start, start + 50);
  const next = start + 50 < found.length ? (entries.at(-1)?.id ?? null) : null;
  return Promise.resolve({ status: "found", entries, next });
};

beforeAll(async () => {
  platform = await startAdministration({
    operations: { sessionsForAdmin, levelOf: () => Promise.resolve(12) },
  });
});
afterAll(async () => platform[Symbol.asyncDispose]());

const all = () => platform.callAs(["players.read", "players.email", "wallets.read"]);
const readTransactions = async (id: string, query = "") => {
  const answer = await platform.callAs(["wallets.read"]).get(`/players/${id}/transactions${query}`);
  expect(answer.status).toBe(200);
  return adminTransactionsSchema.parse(answer.body);
};
const readSessions = async (query = "") => {
  const answer = await platform
    .callAs(["sessions.read"])
    .get(`/players/${busyPlayer}/sessions${query}`);
  return adminSessionsSchema.parse(answer.body);
};

describe("A player", () => {
  // [test:content-management/fr-016#1]
  it("is found by each exact value, without the email address if the right is missing", async () => {
    const { id, email } = await platform.createPlayer();
    const found = await all().search("accountId", id.toUpperCase());
    const player = foundPlayerSchema.parse(found.body);
    expect(player).toEqual({
      accountId: id,
      nickname: expect.any(String),
      registeredAt: platform.now().toISOString(),
      state: "active",
      block: null,
      email: { address: email, confirmed: false },
      balances: { beads: 1000, stitches: 0 },
      level: 12,
    });
    const nickname = player.nickname ?? "";
    expect((await all().search("nickname", nickname.toLowerCase())).body).toEqual(found.body);
    expect((await all().search("email", ` ${email.toUpperCase()} `)).body).toEqual(found.body);

    const support = platform.callAs(["players.read"]);
    const { email: _email, balances: _balances, ...rest } = player;
    expect((await support.search("nickname", nickname)).body).toEqual(rest);
    for (const value of [email, "nobody@example.com"]) {
      const refused = await support.search("email", value);
      expect(describeAnswer(refused)).toBe("403 forbidden");
      expect(readError(refused.body).details).toEqual({ permission: "players.email" });
    }
    for (const part of [nickname.slice(0, -1), `${nickname}1`, "%"])
      expect(describeAnswer(await all().search("nickname", part))).toBe("404 not_found");
    expect(
      describeAnswer(await platform.callAs(["wallets.read"]).search("nickname", nickname)),
    ).toBe("403 forbidden");
  });

  it("is shown with a block, its reason and its end", async () => {
    const { id } = await platform.createPlayer();
    const reason = "Several accounts in one tournament";
    const endsAt = new Date(platform.now().getTime() + DAY_MS).toISOString();
    await platform.callAs().command(`/players/${id}/block`, { reason, endsAt });
    expect((await all().search("accountId", id)).body).toMatchObject({
      state: "blocked",
      block: { since: platform.now().toISOString(), endsAt, reason },
    });
  });

  it("who deleted the account is only found by the identifier", async () => {
    const { id, email, token } = await platform.createPlayer();
    const before = foundPlayerSchema.parse((await all().search("accountId", id)).body);
    expect((await platform.deleteAccount(token)).status).toBeLessThan(300);
    expect((await all().search("accountId", id)).body).toEqual({
      accountId: id,
      nickname: null,
      registeredAt: null,
      state: "deleted",
      block: null,
      email: null,
      balances: { beads: 0, stitches: 0 },
    });
    for (const [by, value] of [
      ["email", email],
      ["nickname", before.nickname ?? ""],
    ] as const)
      expect(describeAnswer(await all().search(by, value))).toBe("404 not_found");
    expect((await readTransactions(id)).entries).toHaveLength(2);
  });
});

describe("Transactions and sessions", () => {
  // [test:content-management/fr-017#1]
  it("appear 50 at a time, and a player without any gets an empty list", async () => {
    const { id } = await platform.createPlayer();
    for (let amount = 1; amount <= 119; amount += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- their order is the subject
      await platform.post(describePayout(id, amount));
    }
    const pages = [await readTransactions(id)];
    for (let cursor = pages[0]?.next; typeof cursor === "string"; cursor = pages.at(-1)?.next) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each page names the next one
      pages.push(await readTransactions(id, `?cursor=${cursor}`));
    }
    expect(pages.map(({ entries }) => entries.length)).toEqual([50, 50, 20]);
    const amounts = pages.flatMap(({ entries }) => entries.map(({ amount }) => amount));
    expect(amounts).toEqual([...Array.from({ length: 119 }, (_, index) => 119 - index), 1000]);
    expect(await readTransactions(id, "?kind=shop_purchase")).toEqual({ entries: [], next: null });

    const first = await readSessions();
    const second = await readSessions(`?cursor=${first.next}`);
    expect(second.next).toBeNull();
    // All were charged at the same instant, and still none is missing or there twice.
    expect([...first.entries, ...second.entries]).toEqual(sessions);
    expect(await readSessions("?gameId=memory-grid")).toEqual({ entries: [], next: null });
  });

  // [test:content-management/fr-017-border#1]
  it("have both movements of an exchange at the border of a page", async () => {
    const { id } = await platform.createPlayer();
    await platform.post(describeStitches(id, 100));
    await platform.post(describeExchange(id, { stitches: 100, beads: 10 }));
    for (let amount = 1; amount <= 49; amount += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- their order is the subject
      await platform.post(describePayout(id, amount));
    }
    const first = await readTransactions(id);
    expect(first.entries).toHaveLength(51);
    expect(first.entries.slice(-2)).toMatchObject([
      { kind: "exchange", currency: "stitches", amount: -100 },
      { kind: "exchange", currency: "beads", amount: 10 },
    ]);
    const second = await readTransactions(id, `?cursor=${first.next}`);
    expect(second.entries.map(({ kind }) => kind)).toEqual(["reward_bundle", "starting_grant"]);
  });

  it("can be limited to days, a kind, a session or a game", async () => {
    const { id } = await platform.createPlayer();
    const day = platform.now().toISOString().slice(0, 10);
    platform.advance(DAY_MS);
    const nextDay = platform.now().toISOString().slice(0, 10);
    const stake = describeStake(id, 50);
    await platform.post(stake);
    const read = async (query: string) =>
      (await readTransactions(id, query)).entries.map(({ kind }) => kind);
    expect(await read(`?from=${day}&to=${day}`)).toEqual(["starting_grant"]);
    expect(await read(`?from=${nextDay}`)).toEqual(["session_stake"]);
    expect(await read("?kind=starting_grant")).toEqual(["starting_grant"]);
    expect(await read(`?referenceId=${stake.reference.id}`)).toEqual(["session_stake"]);
    expect((await readSessions("?gameId=dungeon-run")).entries).toEqual([sessions[0]]);
    expect((await readSessions("?from=2027-01-21")).entries).toEqual([]);

    for (const query of ["?from=yesterday", "?cursor=abc", "?limit=1000", "?kind="]) {
      const answer = await platform.callAs().get(`/players/${id}/transactions${query}`);
      expect(describeAnswer(answer), query).toBe("400 invalid_request");
    }
  });

  it("need the right for each of them, and an account that existed", async () => {
    const { id } = await platform.createPlayer();
    const read = async (permission: Permission, path: string) =>
      describeAnswer(await platform.callAs([permission]).get(path));
    expect(await read("sessions.read", `/players/${id}/transactions`)).toBe("403 forbidden");
    expect(await read("wallets.read", `/players/${busyPlayer}/sessions`)).toBe("403 forbidden");
    const nobody = `/players/${randomUUID()}`;
    expect(await read("wallets.read", `${nobody}/transactions`)).toBe("404 not_found");
    expect(await read("sessions.read", `${nobody}/sessions`)).toBe("404 not_found");
  });
});

it("Each search and each opened history is in the audit, without the value that was searched", async () => {
  const { id, email } = await platform.createPlayer();
  await all().search("email", email);
  await all().search("email", "nobody-knows@example.com");
  await readTransactions(id);
  await readSessions();
  const { entries } = await readAuditPage(platform);
  expect(
    entries
      .slice(0, 4)
      .map(({ action, target, result, details }) => [action, target.id, result, details]),
  ).toEqual([
    ["sessions.read", busyPlayer, "done", {}],
    ["wallet.read", id, "done", {}],
    ["player.search", null, "not_found", { by: "email" }],
    ["player.search", id, "done", { by: "email" }],
  ]);
  expect(JSON.stringify(entries)).not.toContain("@");
});
