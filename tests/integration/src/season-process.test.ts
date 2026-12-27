import { randomUUIDv7 } from "node:crypto";

import { boundsOf, seasonAfter, seasonBefore, seasonOf } from "@knit-arcade/api/seasons";
import { createDatabase } from "@knit-arcade/database";
import { ownServices } from "@knit-arcade/test-services";
import { expect, it } from "vitest";

import { startApi } from "./api-process.ts";
import { describeCharge } from "./game-sessions/charge.ts";
import { readAnnouncements, readResults } from "./season-fixture.ts";

it("The API closes the last two seasons by itself after its start, and waits for a session", async () => {
  await using services = await ownServices("season-process");
  const { databaseUrl, valkeyUrl } = services;
  const database = createDatabase({ url: databaseUrl, onError: () => {} });
  try {
    const now = new Date();
    const last = seasonBefore(seasonOf(now));
    const first = seasonBefore(last);
    const accountId = randomUUIDv7();
    await database
      .insertInto("platform.season")
      .values({ id: first, starts_at: boundsOf(first).startsAt, ends_at: boundsOf(first).endsAt })
      .execute();
    await database
      .insertInto("platform.account")
      .values({
        id: accountId,
        email: "purl@example.com",
        email_key: "purl@example.com",
        nickname: "Purl",
        nickname_key: "purl",
        password_hash: "none",
        registered_at: boundsOf(first).startsAt,
      })
      .execute();
    await database
      .insertInto("platform.season_progress")
      .values(
        [first, last].map((id) => ({
          account_id: accountId,
          season_id: id,
          xp: 13_600,
          xp_reached_at: boundsOf(id).startsAt,
        })),
      )
      .execute();
    // The sweeper gives the Game Server 90 seconds after a start of the platform, so it stays open for now.
    const charge = describeCharge(accountId, new Date(boundsOf(last).endsAt.getTime() - 1));
    await database.insertInto("platform.game_session").values(charge).execute();

    await using api = await startApi(databaseUrl, valkeyUrl);
    expect(api.url).toBeDefined();
    const readWaiting = async () =>
      (
        await database
          .selectFrom("platform.season")
          .select("waiting_for")
          .where("id", "=", last)
          .executeTakeFirst()
      )?.waiting_for;
    await expect.poll(readWaiting, { timeout: 30_000 }).toBe("sessions");
    expect(await readAnnouncements(database)).toMatchObject([
      { payload: { seasonId: first, nextSeasonId: seasonAfter(first), participants: 1 } },
    ]);
    expect(await readResults(database, first)).toEqual([
      { accountId, level: 21, xp: 13_600, place: 1 },
    ]);
    expect(await readResults(database, last)).toEqual([]);
  } finally {
    await database.destroy();
  }
});
