import { boundsOf, createSeasonRoutes, ensureSeasons, seasonAfter } from "@knit-arcade/api/seasons";
import {
  seasonAnswerSchema,
  type SeasonResults,
  seasonResultsSchema,
} from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { readCode, registerPlayer, startIdentity, startStores } from "./identity/start-identity.ts";
import { finalize } from "./season-fixture.ts";

// The clock of the platform starts on 4 January 2027.
const FIRST = "2025-10";
const PAST = 15;

let stores: Awaited<ReturnType<typeof startStores>>;
let platform: Awaited<ReturnType<typeof startIdentity>>;

beforeAll(async () => {
  stores = await startStores();
  platform = await startIdentity({
    stores,
    createRoutes: (dependencies) => [createSeasonRoutes(dependencies)],
  });
});
afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await stores[Symbol.asyncDispose]();
});
beforeEach(async () => {
  const { database } = platform;
  await database.deleteFrom("platform.season_result").execute();
  await database.deleteFrom("platform.season_definition").execute();
  await database.deleteFrom("platform.season").execute();
});

async function readSeason(query = "") {
  const { status, body, headers } = await platform.send("GET", `/v1/season${query}`);
  expect(status).toBe(200);
  expect(headers.get("cache-control")).toBe("private, no-store");
  return seasonAnswerSchema.parse(body);
}

async function readResults(token: string, query = ""): Promise<SeasonResults> {
  const { status, body } = await platform.send("GET", `/v1/season/results${query}`, { token });
  expect(status).toBe(200);
  return seasonResultsSchema.parse(body);
}

/** Registers a player and returns the identifier of the account, which no answer contains. */
async function createPlayer() {
  const { email, token } = await registerPlayer(platform);
  const account = await platform.database
    .selectFrom("platform.account")
    .select("id")
    .where("email", "=", email)
    .executeTakeFirstOrThrow();
  return { token, accountId: account.id };
}

const define = (seasonId: string, name: string, description: string | null) =>
  platform.database
    .insertInto("platform.season_definition")
    .values({
      season_id: seasonId,
      document_id: crypto.randomUUID(),
      version: 1,
      name: JSON.stringify({ en: name }),
      description: description && JSON.stringify({ en: description }),
      theme: "winter",
      accepted_at: platform.now(),
    })
    .execute();

describe("The running season", () => {
  // [test:seasons/fr-017#1]
  it("has its month as name and the default theme without a definition", async () => {
    await ensureSeasons(platform.database, platform.now());
    expect(await readSeason()).toEqual({
      now: platform.now().toISOString(),
      season: {
        id: "2027-01",
        // The page forms the name of the month in its language.
        name: null,
        description: null,
        theme: "classic",
        startsAt: "2027-01-01T00:00:00.000Z",
        endsAt: "2027-02-01T00:00:00.000Z",
      },
      previous: null,
    });
  });

  it("has the texts of its definition, in English for an unknown language", async () => {
    await ensureSeasons(platform.database, new Date("2026-12-31T00:00:00.000Z"));
    await define("2027-01", "Frost and Fibre", "The coldest month.");
    await define("2026-12", "Tinsel", null);
    const answer = await readSeason("?locale=tlh");
    expect(answer.season).toMatchObject({
      name: "Frost and Fibre",
      description: "The coldest month.",
      theme: "winter",
    });
    expect(answer.previous).toEqual({ id: "2026-12", name: "Tinsel", state: "closing" });
    expect(await readSeason("?locale=en")).toEqual(answer);

    await platform.database.transaction().execute((tx) => finalize(tx, "2026-12", []));
    expect((await readSeason()).previous?.state).toBe("finalized");
  });
});

describe("The past seasons of a player", () => {
  // [test:seasons/fr-019-guest#1]
  it("are refused to a guest, and never those of another player", async () => {
    await ensureSeasons(platform.database, new Date("2026-12-31T00:00:00.000Z"));
    const [one, other] = [await createPlayer(), await createPlayer()];
    await platform.database
      .transaction()
      .execute((tx) =>
        finalize(tx, "2026-12", [{ accountId: one.accountId, level: 21, xp: 13_600 }]),
      );

    const guest = await platform.send("GET", "/v1/season/results");
    expect([guest.status, readCode(guest)]).toEqual([401, "sign_in_required"]);
    expect(await readResults(other.token, `?accountId=${one.accountId}`)).toEqual({
      results: [],
      nextBefore: null,
    });
    expect(await readResults(one.token)).toEqual({
      results: [
        {
          seasonId: "2026-12",
          name: null,
          level: 21,
          xp: 13_600,
          place: 1,
          nextMultiplier: 1200,
        },
      ],
      nextBefore: null,
    });
  });

  it("come newest first, 12 at a time, and without the season that is being closed", async () => {
    const { accountId, token } = await createPlayer();
    await ensureSeasons(platform.database, boundsOf(FIRST).startsAt);
    await ensureSeasons(platform.database, platform.now());
    const seasonIds = [FIRST];
    while (seasonIds.length < PAST) seasonIds.push(seasonAfter(seasonIds.at(-1) ?? FIRST));
    const [closing, ...finalized] = seasonIds.toReversed();
    expect(closing).toBe("2026-12");
    await platform.database.transaction().execute(async (tx) => {
      // oxlint-disable-next-line no-await-in-loop -- one connection runs them one after the other
      for (const id of finalized) await finalize(tx, id, [{ accountId, level: 3, place: null }]);
    });
    await platform.database
      .insertInto("platform.season_result")
      .values({ season_id: "2026-12", account_id: accountId, level: 9, xp: 900, place: 1 })
      .execute();

    const first = await readResults(token);
    expect(first.results.map(({ seasonId }) => seasonId)).toEqual(finalized.slice(0, 12));
    expect(first.results[0]).toMatchObject({ place: null, nextMultiplier: 1020 });
    expect(first.nextBefore).toBe(finalized[11]);
    const second = await readResults(token, `?before=${first.nextBefore}`);
    expect(second.results.map(({ seasonId }) => seasonId)).toEqual(finalized.slice(12));
    expect(second.nextBefore).toBeNull();

    const wrong = await platform.send("GET", "/v1/season/results?before=January", { token });
    expect([wrong.status, readCode(wrong)]).toEqual([400, "invalid_request"]);
  });
});
