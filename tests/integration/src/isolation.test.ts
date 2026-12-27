import { randomUUID } from "node:crypto";
import { inspect } from "node:util";

import { createDatabase } from "@knit-arcade/database";
import { ownServices, refuseProduction } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { describe, expect, it } from "vitest";

const NICKNAMES = ["Ada", "Grace"];
const PASSWORD = randomUUID();

/** Lets both suites go on together, so that each one looks while the data of the other exists. */
function createBarrier(count: number): () => Promise<void> {
  const { promise, resolve: open } = Promise.withResolvers<void>();
  let missing = count;
  return () => {
    missing -= 1;
    if (missing === 0) open();
    return promise;
  };
}

/** A suite that creates its players, and tells what it finds in its stores. */
async function runSuite(name: string, beads: number, meet: () => Promise<void>) {
  await using services = await ownServices(name);
  const askValkey = async (...words: string[]) =>
    (await services.valkey.exec(["valkey-cli", ...words])).output.trim();
  const database = createDatabase({ url: services.databaseUrl, onError: () => {} });
  try {
    await sql`create table platform.planted (nickname text primary key, beads integer)`.execute(
      database,
    );
    for (const nickname of NICKNAMES) {
      await sql`insert into platform.planted values (${nickname}, ${beads})`.execute(database);
      await askValkey("SET", `beads:${nickname}`, String(beads));
    }
    await meet();
    await askValkey("INCR", "beads:Ada");
    await sql`update platform.planted set beads = beads + 1 where nickname = 'Ada'`.execute(
      database,
    );
    await meet();
    const { rows } = await sql`select * from platform.planted order by nickname`.execute(database);
    const cached = await askValkey("MGET", ...NICKNAMES.map((nickname) => `beads:${nickname}`));
    return { rows, cached, keys: await askValkey("DBSIZE") };
  } finally {
    await database.destroy();
  }
}

// [test:platform-quality/fr-003#1]
describe("The data of a suite", () => {
  it("is not seen by another suite that uses the same names at the same time", async () => {
    const [written, changed] = [createBarrier(2), createBarrier(2)];
    const createMeeting = () => {
      const meetings = [written, changed];
      return async () => meetings.shift()?.();
    };
    const suites = await Promise.all([
      runSuite("same-name", 10, createMeeting()),
      runSuite("same-name", 500, createMeeting()),
    ]);
    const expected = [10, 500].map((beads) => ({
      rows: [
        { nickname: "Ada", beads: beads + 1 },
        { nickname: "Grace", beads },
      ],
      cached: `${beads + 1}\n${beads}`,
      keys: "2",
    }));
    expect(suites).toEqual(expected);
  });

  it.each([
    ["the address of the platform", "https://knit-arcade.win/games"],
    ["a name of the inventory", "api.knit-arcade.win"],
    ["another name below it", "https://pier.knit-arcade.win"],
    ["another spelling", "HTTPS://KNIT-ARCADE.WIN.:443"],
    ["a database", `postgres://knit_api:${PASSWORD}@knit-arcade.win:5432/knit_arcade`],
    [
      "a host in the options",
      `postgres://knit_api:${PASSWORD}@localhost/x?host=api.knit-arcade.win`,
    ],
    ["the address of the server", `redis://:${PASSWORD}@192.0.2.1:6379`],
    ["the address of the server in IPv6", "http://[2001:DB8:0::1]:8080"],
    ["a name that leads to the server", "https://alias.example"],
  ])("never comes from production: %s", async (_, address) => {
    const refused = await refuseProduction(address, resolveName).catch(String);
    expect(refused).toMatch(/belongs to production/);
    expect(refused).not.toContain(PASSWORD);
  });

  it.each([
    `postgres://test:${PASSWORD}@localhost:49153/test`,
    "redis://127.0.0.1:6379",
    "http://[::1]:3000",
    "http://web:3000",
    "https://knit-arcade.win.example",
    "https://notknit-arcade.win",
    "192.0.2.77",
  ])("may come from %s", async (address) => {
    await expect(refuseProduction(address, resolveName)).resolves.toBeUndefined();
  });

  it("refuses the names of production also without DNS", async () => {
    await expect(refuseProduction("https://knit-arcade.win", resolveNothing)).rejects.toThrow(
      "knit-arcade.win belongs to production",
    );
  });
});

it("does not show an address that it cannot read", async () => {
  const refused = await refuseProduction(`redis://:${PASSWORD}@a b:6379`, resolveName).catch(
    (error: unknown) => error,
  );
  expect(refused).toBeInstanceOf(Error);
  expect(inspect(refused)).not.toContain(PASSWORD);
});

const resolveNothing = async (): Promise<string[]> => [];

/** Answers instead of DNS. */
async function resolveName(name: string): Promise<string[]> {
  if (name === "alias.example") return ["192.0.2.1"];
  return name === "s3.knit-arcade.win" ? ["192.0.2.1", "2001:db8::1"] : [];
}
