import { randomUUID } from "node:crypto";

import { createAccountParticipants } from "@knit-arcade/api/account-participants";
import { applyShippedDefinitions } from "@knit-arcade/api/administration";
import { createLogger } from "@knit-arcade/api/logger";
import { createItemKind, DEFAULT_ITEMS } from "@knit-arcade/api/shop";
import { createWallet } from "@knit-arcade/api/wallet";
import { getMailpitUrls, startMailpit } from "@knit-arcade/test-services";
import { type RawBuilder, sql } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";

import { describeCharge } from "../game-sessions/charge.ts";
import { waitForTokens } from "./mailbox.ts";
import {
  createEmail,
  findAccountId,
  PASSWORD,
  readEverything,
  readTables,
  registerPlayer,
  startIdentity,
  startStores,
} from "./start-identity.ts";

/**
 * What still names the account after its deletion, because it explains the movement of value, the results of others or the actions
 * of administrators. Events leave by themselves after a while.
 */
const REMAINING = [
  "account",
  "admin_audit_entry",
  "game_session",
  "ledger_posting",
  "ledger_transaction",
  "outbox_delivery",
  "outbox_event",
  "tournament_attempt",
  "tournament_entry",
  "tournament_result",
  "wallet",
];

/** Participants without a part in the export. The wallet has all exchanges, and the audit belongs to the administrators. */
const NOT_EXPORTED = new Set(["exchange", "administration"]);

let stores: Awaited<ReturnType<typeof startStores>>;
let mailpit: Awaited<ReturnType<typeof startMailpit>>;
let mailbox: string;
let platform: Awaited<ReturnType<typeof startIdentity>>;

const clock = () => platform.now();
const wallet = createWallet({ clock, names: {} });
const participants = createAccountParticipants({ wallet: wallet.walletParticipant, clock });

beforeAll(async () => {
  [stores, mailpit] = await Promise.all([startStores(), startMailpit()]);
  const urls = getMailpitUrls(mailpit);
  mailbox = urls.mailbox;
  platform = await startIdentity({
    stores,
    smtpUrl: urls.smtp,
    participants,
    grantEmailBonus: wallet.grantEmailBonus,
  });
  const { database } = platform;
  const logger = createLogger("silent");
  await applyShippedDefinitions({ database, clock, logger }, [createItemKind({ clock, logger })]);
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await Promise.all([stores[Symbol.asyncDispose](), mailpit.stop()]);
});

const run = async (statements: readonly RawBuilder<unknown>[]): Promise<void> => {
  // oxlint-disable-next-line eslint/no-await-in-loop -- later rows refer to earlier ones
  for (const statement of statements) await statement.execute(platform.database);
};

/** The tables of the platform with a row that has this text. */
const findTables = async (text: string): Promise<string[]> =>
  [...(await readTables(platform.database))]
    .filter(([, rows]) => rows.some((row) => row.includes(text)))
    .map(([name]) => name)
    .toSorted();

/** Every table that says to which account a row belongs. A new module is included by itself. */
async function findTablesWithAccounts(): Promise<string[]> {
  const { rows } = await sql<{ name: string }>`
    select table_name as name from information_schema.columns
    where table_schema = 'platform' and column_name = 'account_id'`.execute(platform.database);
  return rows.map(({ name }) => name);
}

/** A player with a row in every table that knows accounts. A new table needs a line here. */
async function createPlayerWithEverything() {
  const { email, token } = await registerPlayer(platform);
  const accountId = await findAccountId(platform.database, email);
  await waitForTokens(mailbox, email, "/confirm-email");
  const { nickname } = await platform.database
    .selectFrom("platform.account")
    .select("nickname")
    .where("id", "=", accountId)
    .executeTakeFirstOrThrow();
  if (nickname === null) throw new Error("The player has no nickname");
  const pending = createEmail();
  const change = { email: pending, currentPassword: PASSWORD };
  await platform.send("PUT", "/v1/account/email", { token, body: change });
  await waitForTokens(mailbox, pending, "/confirm-email");

  const text = `${nickname} wrote from ${email}`;
  const now = platform.now();
  const later = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const earlier = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const actor = { administratorId: randomUUID() };
  for (const currency of ["beads", "stitches"] as const) {
    const correction = { accountId, currency, amount: 700, reason: text, actor };
    // oxlint-disable-next-line eslint/no-await-in-loop -- both change the same wallet
    const { status } = await platform.database
      .transaction()
      .execute((tx) => wallet.adjustBalance(tx, { ...correction, key: `admin:${randomUUID()}` }));
    expect(status).toBe("done");
  }
  const session = {
    ...describeCharge(accountId, now),
    state: "refunded",
    ended_at: now,
    refund_reason: "not_started",
    refund_amount: 50,
  };
  await platform.database.insertInto("platform.game_session").values(session).execute();

  const recorded = sql`(select id from platform.ledger_transaction
    where account_id = ${accountId} order by sequence limit 1)`;
  const [grantId, tournamentId, eventId] = [randomUUID(), randomUUID(), randomUUID()];
  const achievementId = randomUUID();
  await run([
    sql`insert into platform.email_message
      values (${randomUUID()}, ${accountId}, 'confirm', ${email}, null, ${now}, ${later}, ${later}, 1, 'waiting')`,
    sql`insert into platform.account_block
      values (${randomUUID()}, ${accountId}, ${text}, 'admin', ${earlier}, ${now})`,
    sql`insert into platform.wallet_refill
      values (${accountId}, '2027-01-04', ${randomUUID()}, ${recorded})`,
    sql`insert into platform.currency_exchange
      values (${recorded}, ${accountId}, ${randomUUID()}, '2027-01-04', 100, 1000, ${now})`,
    sql`insert into platform.owned_item
      values (${accountId}, ${DEFAULT_ITEMS.avatar}, ${now}, 'level')`,
    sql`insert into platform.item_grant
      values (${accountId}, 'level', 'level:1', ${DEFAULT_ITEMS.avatar}, 'compensated', ${recorded}, ${now})`,
    sql`insert into platform.reward_grant
      values (${grantId}, ${accountId}, 'calendar', '2027-01-04', 0, 10, '{xp}', '[]', ${now}, ${now})`,
    sql`insert into platform.booster
      values (${randomUUID()}, ${accountId}, 'xp', ${now}, ${later}, ${grantId})`,
    sql`insert into platform.calendar_day
      values (${accountId}, '2027-01-04', 'claimed', null, ${randomUUID()}, ${now}, ${grantId})`,
    sql`insert into platform.loyalty_grant
      values (${randomUUID()}, ${accountId}, 'session', ${session.id}, ${session.id}, '2027-01', ${now},
        50, 1000, 1000, 50, false, null, null, ${now})`,
    // A result is only possible before the season is final.
    sql`insert into platform.season (id, starts_at, ends_at) values ('2026-12', '2026-12-01Z', '2027-01-01Z')
      on conflict (id) do update set finalized_at = null`,
    sql`insert into platform.season_result
      select '2026-12', ${accountId}, 21, 13600, coalesce(max(place), 0) + 1 from platform.season_result`,
    sql`update platform.season set finalized_at = ends_at where id = '2026-12'`,
    sql`insert into platform.season_progress values (${accountId}, '2027-01', 200, ${now})`,
    sql`insert into platform.xp_award
      values (${accountId}, 'session', ${session.id}, '2027-01', 200, 1000, 200, 200, ${now}, ${now})`,
    sql`insert into platform.level_reward
      values (${accountId}, '2027-01', 2, 'session', ${session.id}, null, false, ${now})`,
    sql`insert into platform.game_best_score
      values ('2027-01', 'meteor-rush', ${accountId}, 1728, ${now}, ${session.id})`,
    sql`insert into platform.achievement_definition (id, version, metric, period, bronze, silver, gold,
        title, description, counts_from, updated_at)
      values (${achievementId}, 1, 'active_days', 'season', 1, 2, 3, '{"en": "Regular"}', '{"en": "Play"}', ${now}, ${now})`,
    sql`insert into platform.achievement_progress
      values (${accountId}, ${achievementId}, '2027-01', 1)`,
    sql`insert into platform.achievement_mark
      values (${accountId}, ${achievementId}, '2027-01', '2027-01-04')`,
    sql`insert into platform.achievement_tier
      values (${accountId}, ${achievementId}, '2027-01', 'bronze', ${now}, ${session.id})`,
    sql`insert into platform.quest_day (account_id, day, created_at)
      values (${accountId}, '2027-01-04', ${now})`,
    sql`insert into platform.quest (id, account_id, day, difficulty, kind, target, reason, counts_from)
      values (${randomUUID()}, ${accountId}, '2027-01-04', 'easy', 'play_sessions', 2, 'first_steps', ${now})`,
    sql`insert into platform.player_game_statistics
      values (${accountId}, 'meteor-rush', 3, 1728, 720)`,
    sql`insert into platform.player_counted_session values (${session.id}, ${accountId})`,
    sql`insert into platform.player_tournament_result
      values (${accountId}, ${tournamentId}, '{"en": "Winter Weekend"}', '{meteor-rush}', 2, 9, ${now})`,
    sql`insert into platform.tournament
      values (${tournamentId}, '{"name": {"en": "Winter Weekend"}}', 'free', 50, ${earlier}, ${now}, 'finalized', null, ${now}, ${earlier})`,
    sql`insert into platform.tournament_game values (${tournamentId}, 'meteor-rush', 1)`,
    sql`insert into platform.tournament_entry
      values (${randomUUID()}, ${tournamentId}, ${accountId}, 50, ${earlier}, ${randomUUID()})`,
    sql`insert into platform.tournament_attempt
      values (${session.id}, ${tournamentId}, ${accountId}, 'meteor-rush', ${earlier}, 720)`,
    sql`insert into platform.tournament_result
      values (${tournamentId}, ${accountId}, 2, 720, 1, 30)`,
    sql`insert into platform.saved_game
      values (${accountId}, 'meteor-rush', 1, 1, ${JSON.stringify({ journal: nickname })}, ${now})`,
    sql`insert into platform.outbox_event (id, name, version, occurred_at, account_id, payload, stored_at)
      values (${eventId}, 'game_session.settled', 1, ${now}, ${accountId}, '{}', ${now})`,
    sql`insert into platform.outbox_delivery
      select id, 'test', account_id, position, occurred_at, 0, ${now}, ${now}
      from platform.outbox_event where id = ${eventId}`,
    sql`insert into platform.admin_audit_entry
      values (${randomUUID()}, ${now}, ${actor.administratorId}, 'Ada', 'account.block', 'player',
        ${accountId}, ${text}, null, 'done', ${JSON.stringify({ nickname, email })})`,
  ]);
  return { email, token, accountId, pending, nickname };
}

it("An export has a part for every module with data of the player", async () => {
  const { token, accountId, email } = await createPlayerWithEverything();
  const { status, body } = await platform.send("POST", "/v1/account/export", { token });
  expect(status).toBe(200);
  const { modules } = Object(body);
  const names = participants.map(({ name }) => name).filter((name) => !NOT_EXPORTED.has(name));
  expect(Object.keys(modules)).toEqual(["account", ...names]);
  const avatar = { name: { en: expect.any(String) } };
  expect(modules).toMatchObject({
    account: { email, blocks: [{}] },
    wallet: { beads: 1700, stitches: 700 },
    gameSessions: [{ gameId: "meteor-rush", refund: { reason: "not_started", amount: 50 } }],
    profile: {
      appearance: { avatar: avatar.name },
      games: [{ gameId: "meteor-rush", sessions: 3 }],
      tournaments: [{ name: { en: "Winter Weekend" }, place: 2 }],
    },
    items: { owned: [avatar], compensated: [avatar] },
    rewards: {
      calendar: [{ day: "2027-01-04", way: "claimed" }],
      bundles: [{ source: "calendar", stitches: 10 }],
      boosters: [{ kind: "xp" }],
    },
    tournaments: [{ name: { en: "Winter Weekend" }, paidBeads: 50, place: 2, attempts: [{}] }],
    loyalty: [{ cause: "session", base: 50, amount: 50 }],
    progression: {
      seasons: [{ season: "2027-01", level: 2, xp: 200 }],
      awards: [{ source: "session", xp: 200 }],
      levelRewards: [{ level: 2 }],
    },
    savedGames: [{ gameId: "meteor-rush", revision: 1, document: { journal: expect.any(String) } }],
    leaderboards: { bestScores: [{ season: "2027-01", gameId: "meteor-rush", score: 1728 }] },
    achievements: {
      progress: [{ achievement: "Regular", period: "2027-01", value: 1 }],
      tiers: [{ achievement: "Regular", period: "2027-01", tier: "bronze" }],
    },
    seasons: [
      { season: "2026-12", level: 21, xp: 13_600, place: expect.any(Number), nextMultiplier: 1200 },
    ],
    quests: [{ day: "2027-01-04", kind: "play_sessions", progress: 0, state: "open" }],
  });
  expect(JSON.stringify(body)).not.toContain(accountId);
  expect(JSON.stringify(body)).not.toContain("wrote from");
});

// [test:player-identity/sc-002#1]
it("A deletion with data in every module leaves no address and no nickname, and a ledger whose sum is zero", async () => {
  const { email, token, accountId, pending, nickname } = await createPlayerWithEverything();
  const personal = [email, pending, nickname].map((text) => text.toLowerCase());
  const before = (await readEverything(platform.database)).toLowerCase();
  for (const text of personal) expect(before).toContain(text);
  // Otherwise this test would say nothing about one of the modules.
  expect(await findTables(accountId)).toEqual(
    expect.arrayContaining(await findTablesWithAccounts()),
  );

  const answer = await platform.send("POST", "/v1/account/delete", {
    token,
    body: { currentPassword: PASSWORD },
  });
  expect(answer.status).toBe(204);
  const after = (await readEverything(platform.database)).toLowerCase();
  for (const text of personal) {
    expect(after).not.toContain(text);
    expect(platform.logs().toLowerCase()).not.toContain(text);
  }
  expect(await findTables(accountId)).toEqual(REMAINING);
  const { rows } = await sql`
    select currency, sum(amount)::int as sum from platform.ledger_posting
    group by currency order by currency`.execute(platform.database);
  expect(rows).toEqual([
    { currency: "beads", sum: 0 },
    { currency: "stitches", sum: 0 },
  ]);
});
