import { type SeasonClosingOptions, createSeasonClosing } from "@knit-arcade/api/seasons";
import { sql } from "kysely";
import { expect, it } from "vitest";

import { startWholePlatform } from "./season-composed-fixture.ts";
import { startClosing } from "./season-fixture.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const END = Date.parse("2027-02-01T00:00:00.000Z");
/** The Game Server ends a game 870 seconds after its charge, and the platform refunds it 30 seconds later. */
const LONGEST_SESSION_MS = 880 * SECOND;
const PLAYERS = 10_000;

// [test:seasons/sc-001#1]
it("A season is finalized 20 minutes after its end at the latest", async () => {
  await using platform = await startWholePlatform();
  platform.outbox.start();
  platform.moveTo("2027-01-31T23:55:00.000Z");
  const [slow, lost, idle] = [
    await platform.addPlayer(),
    await platform.addPlayer(),
    await platform.addPlayer(),
  ];
  await platform.passTime(4 * MINUTE + 59 * SECOND);
  const longest = await platform.begin(slow);
  // The Game Server never reports this one again, and nobody starts the other one.
  await platform.begin(lost);
  await platform.start(idle);
  const chargedAt = platform.clock().getTime();

  let isPlaying = true;
  const results: number[] = [];
  while (
    (await platform.readWaiting("2027-01")) !== "nothing" &&
    platform.clock().getTime() < END + 30 * MINUTE
  ) {
    await platform.passTime(10 * SECOND);
    if (isPlaying) await longest.server.lease();
    if (isPlaying && platform.clock().getTime() - chargedAt >= LONGEST_SESSION_MS) {
      isPlaying = false;
      results.push((await longest.server.result()).status);
    }
    // The loop looks every 30 seconds.
    if (Math.floor(platform.clock().getTime() / SECOND) % 30 === 29) {
      await platform.closing.close();
    }
    await platform.untilDelivered();
  }
  const { finalized_at: finalizedAt } = await platform.database
    .selectFrom("platform.season")
    .select("finalized_at")
    .where("id", "=", "2027-01")
    .executeTakeFirstOrThrow();
  expect(results).toEqual([200]);
  expect(finalizedAt).not.toBeNull();
  const waited = Number(finalizedAt) - END;
  expect(waited).toBeGreaterThan(14 * MINUTE);
  expect(waited).toBeLessThanOrEqual(20 * MINUTE);
  expect(await platform.readResults("2027-01")).toMatchObject([{ accountId: slow, place: 1 }]);
});

// [test:seasons/sc-002#1]
it("A season with 10 000 players is finalized within 60 seconds, while others play", async () => {
  await using platform = await startWholePlatform();
  platform.moveTo("2027-01-31T12:00:00.000Z");
  await platform.addStandings(PLAYERS, "2027-01");
  const player = await platform.addPlayer();
  platform.moveTo("2027-02-01T00:00:01.000Z");

  const play = async (): Promise<void> => {
    const { server } = await platform.begin(player, { stake: 10 });
    platform.clock.moveBy(20 * SECOND);
    expect((await server.result()).status).toBe(200);
  };
  const options: SeasonClosingOptions = {
    ...platform.closingOptions,
    blockedAccounts: async (tx, instant) => {
      // One whole session happens in the middle of the closing, whatever the machine does meanwhile.
      await play();
      return platform.closingOptions.blockedAccounts(tx, instant);
    },
  };
  const startedAt = performance.now();
  await createSeasonClosing(options).close();
  expect(performance.now() - startedAt).toBeLessThan(MINUTE);
  await play();

  const { rows } = await sql`
    select count(*)::int as results, count(distinct place)::int as places, min(place) as first, max(place) as last
    from platform.season_result where season_id = '2027-01'`.execute(platform.database);
  expect(rows).toEqual([{ results: PLAYERS, places: PLAYERS, first: 1, last: PLAYERS }]);
  expect(await platform.readAwards(player, "2027-02")).toContainEqual(
    expect.objectContaining({ source: "session" }),
  );
});

/** The connection breaks right after this, as with the end of the process. */
const breakConnection = (table: string, event: string, timing: "statement" | "commit") => sql`
  create ${sql.raw(timing === "commit" ? "constraint " : "")}trigger test_break after ${sql.raw(event)}
  on ${sql.table(table)} ${sql.raw(timing === "commit" ? "deferrable initially deferred for each row" : "")}
  execute function platform.test_break()`;

/** Does the work, and stops the closing before anybody hears of it. */
const failAfter =
  <Input extends unknown[], Output>(work: (...input: Input) => Promise<Output>) =>
  async (...input: Input): Promise<Output> => {
    await work(...input);
    throw new Error("The closing stops here");
  };

// [test:seasons/sc-003#1]
it("A closing that is stopped after each step leads to the same results", async () => {
  await using seasons = await startClosing("season-closing-limits");
  const { database, options } = seasons;
  await sql`
    create function platform.test_break() returns trigger language plpgsql as $$
    begin
      perform pg_terminate_backend(pg_backend_pid());
      return null;
    end $$`.execute(database);
  await seasons.startAt("2027-01-20T00:00:00.000Z");
  const players = [];
  // More than a page, with equal XP and somebody who is blocked.
  await sql`
    insert into platform.account (id, email, email_key, nickname, nickname_key, password_hash, registered_at)
    select id, id, id, 'Purl' || right(id::text, 12), 'purl' || right(id::text, 12), 'none', ${seasons.clock()}
    from (select gen_random_uuid() as id from generate_series(1, 1500)) as fresh`.execute(database);
  await sql`
    insert into platform.season_progress (account_id, season_id, xp, xp_reached_at)
    select id, '2027-01', 1 + (row_number() over (order by id)) % 400, ${seasons.clock()}
    from platform.account`.execute(database);
  players.push(await seasons.addPlayer({ xp: 13_600 }), await seasons.addPlayer({ xp: 9000 }));
  const [best = "", blocked = ""] = players;
  seasons.blocked.add(blocked);
  await seasons.restartAt("2027-02-01T00:10:00.000Z");

  const readOutcome = async () => ({
    results: await seasons.readResults("2027-01"),
    announcements: await seasons.readAnnouncements(),
    season: await seasons.readSeason("2027-01"),
  });
  /** Undoes a closing, which only a test can. */
  const reopen = async (): Promise<void> => {
    await sql`truncate platform.season_result`.execute(database);
    await database.deleteFrom("platform.outbox_event").execute();
    await sql`update platform.season set finalized_at = null, waiting_for = null`.execute(database);
  };
  await seasons.closing.close();
  const expected = await readOutcome();
  expect(expected.results).toHaveLength(1502);
  expect(expected.results[0]).toEqual({ accountId: best, level: 21, xp: 13_600, place: 1 });
  expect(expected.announcements).toHaveLength(1);

  const { conditions, standings, blockedAccounts, publish } = options;
  const interrupted: readonly (readonly [string, Partial<SeasonClosingOptions>])[] = [
    ["sessions", { conditions: { ...conditions, sessions: failAfter(conditions.sessions) } }],
    [
      "tournaments",
      { conditions: { ...conditions, tournaments: failAfter(conditions.tournaments) } },
    ],
    ["events", { conditions: { ...conditions, events: failAfter(conditions.events) } }],
    ["standings", { standings: { page: failAfter(standings.page) } }],
    ["blocks", { blockedAccounts: failAfter(blockedAccounts) }],
    ["announcement", { publish: failAfter(publish) }],
  ];
  const broken = [
    ["platform.season_result", "insert", "statement"],
    ["platform.season", "update of finalized_at", "statement"],
    ["platform.outbox_event", "insert", "statement"],
    ["platform.outbox_event", "insert", "commit"],
  ] as const;

  const expectNothing = async (step: string): Promise<void> => {
    expect(await readOutcome(), step).toEqual({
      results: [],
      announcements: [],
      season: { finalizedAt: null, waitingFor: "closing" },
    });
  };
  for (const [step, change] of interrupted) {
    await reopen();
    await seasons.createClosing(change).close();
    await expectNothing(step);
    await seasons.closing.close();
    expect(await readOutcome(), step).toEqual(expected);
  }
  for (const [table, event, timing] of broken) {
    const step = `${event} on ${table}, ${timing}`;
    await reopen();
    await breakConnection(table, event, timing).execute(database);
    await seasons.closing.close();
    await sql`drop trigger test_break on ${sql.table(table)}`.execute(database);
    await expectNothing(step);
    await seasons.closing.close();
    expect(await readOutcome(), step).toEqual(expected);
  }
});
