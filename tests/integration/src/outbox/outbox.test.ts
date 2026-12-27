import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import {
  createOutbox,
  type EventConsumer,
  hasPendingEvents,
  type Outbox,
} from "@knit-arcade/api/outbox";
import type { DomainEvent } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { asyncProperty, assert as check, integer, array, record } from "fast-check";
import { sql } from "kysely";
import { pino } from "pino";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createAccount,
  createClock,
  describeSettlement,
  lockAccount,
  startTestDatabase,
} from "../game-sessions/test-database.ts";
import { createEffects, payloads, readEffects, recordEffect } from "./effects.ts";

const FATAL_SCORE = 666;
const FRAGILE = fileURLToPath(new URL("./fragile-process.ts", import.meta.url));
const SECOND = 1000;

let server: Awaited<ReturnType<typeof startTestDatabase>>;
let database: Database;
let clock: ReturnType<typeof createClock>;
let log: { level: number; msg: string; consumer?: string; attempts?: number }[];
const started: Outbox[] = [];
const gates: PromiseWithResolvers<void>[] = [];

beforeAll(async () => {
  server = await startTestDatabase();
  ({ database } = server);
  await createEffects(database);
});

beforeEach(async () => {
  clock = createClock("2026-12-27T12:00:00.000Z");
  log = [];
  await sql`truncate platform.outbox_event cascade`.execute(database);
  await sql`truncate public.effect`.execute(database);
});

afterEach(async () => {
  for (const gate of gates.splice(0)) gate.resolve();
  await Promise.all(started.splice(0).map((outbox) => outbox.stop()));
});

afterAll(() => server[Symbol.asyncDispose]());

/** An outbox as one process has it. */
function open(consumers: readonly EventConsumer[], now = clock.now, pool = database): Outbox {
  const lines = { write: (line: string) => void log.push(JSON.parse(line)) };
  const outbox = createOutbox({ database: pool, logger: pino({}, lines), now, payloads });
  for (const each of consumers) outbox.subscribe(each);
  return outbox;
}

function start(outbox: Outbox): Outbox {
  outbox.start();
  started.push(outbox);
  return outbox;
}

/** Holds a consumer until the test opens it. The end of the test opens it at the latest. */
function createGate(): PromiseWithResolvers<void> {
  const gate = Promise.withResolvers<void>();
  gates.push(gate);
  return gate;
}

type Reaction = (event: DomainEvent, accountId: string | null) => Promise<void> | void;

/** Records its effect, and then does what the test wants. */
function consumer(name: string, react: Reaction = () => {}): EventConsumer {
  return {
    name,
    events: ["game_session.settled"],
    handle: async (transaction, event, accountId) => {
      if (accountId !== null) await lockAccount(transaction, accountId);
      await recordEffect(transaction, { consumer: name, eventId: event.id, accountId });
      await react(event, accountId);
    },
  };
}

/** Waits in each delivery, and does not lock the account, so that more can be settled meanwhile. */
function waitingConsumer(name: string) {
  const isHandling = Promise.withResolvers<void>();
  const gate = createGate();
  const waiting: EventConsumer = {
    name,
    events: ["game_session.settled"],
    handle: async (transaction, { id }, accountId) => {
      await recordEffect(transaction, { consumer: name, eventId: id, accountId });
      isHandling.resolve();
      await gate.promise;
    },
  };
  return { waiting, isHandling: isHandling.promise, goOn: gate.resolve };
}

/** Settles as the module of sessions will: the change of the balance and its event in one transaction. */
async function settle(outbox: Outbox, accountId: string, score?: number): Promise<string> {
  const chargedAt = clock.now();
  const payload = describeSettlement(chargedAt, clock.now(), score);
  await database.transaction().execute(async (transaction) => {
    await lockAccount(transaction, accountId);
    await sql`update public.test_account set beads = beads + 54 where id = ${accountId}`.execute(
      transaction,
    );
    await outbox.publish(transaction, {
      name: "game_session.settled",
      version: 1,
      occurredAt: chargedAt,
      accountId,
      payload,
    });
  });
  outbox.wake();
  return payload.gameSessionId;
}

/** Waits for the end that its own consumer causes, and for the last line of the log. */
const untilItEnds = async (child: ChildProcess) => {
  await once(child, "close");
  expect(child.signalCode).toBe("SIGKILL");
};

// Each look at the clock is a minute later than the one before, so no pause lasts.
const nowInAMinute = () => {
  clock.advance(60 * SECOND);
  return clock.now();
};

const accountsOf = ({ payload }: DomainEvent) =>
  z.object({ accountIds: z.array(z.string()) }).parse(payload).accountIds;

const closeFor = (outbox: Outbox, accountIds: readonly string[]) =>
  database.transaction().execute((transaction) =>
    outbox.publish(transaction, {
      name: "test.closed",
      version: 1,
      occurredAt: clock.now(),
      accountId: null,
      payload: { accountIds },
    }),
  );

const readEvents = () =>
  database.selectFrom("platform.outbox_event").selectAll().orderBy("position").execute();
const readDeliveries = (name: string) =>
  database
    .selectFrom("platform.outbox_delivery")
    .selectAll()
    .where("consumer", "=", name)
    .orderBy("position")
    .execute();
const isPending = (occurredBefore = new Date("2100-01-01")) =>
  database
    .transaction()
    .execute((transaction) => hasPendingEvents(transaction, { occurredBefore }));
/** Longer than the second after which the outbox looks by itself, also on a busy machine. */
const eventually = (assertion: () => Promise<void> | void) =>
  vi.waitFor(assertion, { timeout: 20_000 });
const untilNothingIsPending = () => eventually(async () => expect(await isPending()).toBe(false));
const untilAttempts = (name: string, attempts: number) =>
  eventually(async () => expect((await readDeliveries(name))[0]?.attempts).toBe(attempts));

describe("A settlement", () => {
  it("is delivered to each consumer once, with the envelope of the contract", async () => {
    const seen: DomainEvent[] = [];
    const outbox = start(
      open([consumer("statistics", (event) => void seen.push(event)), consumer("quests")]),
    );
    const accountId = await createAccount(database);
    const gameSessionId = await settle(outbox, accountId);
    await untilNothingIsPending();

    // Another start finds nothing to repeat.
    clock.advance(3600 * SECOND);
    const other = await createAccount(database);
    await settle(start(open([consumer("statistics"), consumer("quests")])), other);
    await untilNothingIsPending();

    const events = await readEvents();
    expect(events).toHaveLength(2);
    expect(seen[0]).toEqual({
      id: events[0]?.id,
      name: "game_session.settled",
      version: 1,
      occurredAt: new Date("2026-12-27T12:00:00.000Z"),
      accountId,
      payload: expect.objectContaining({ gameSessionId, payout: 54 }),
    });
    for (const name of ["statistics", "quests"]) {
      expect(await readEffects(database, name)).toEqual(
        events.map(({ id, account_id }) => ({
          consumer: name,
          eventId: id,
          accountId: account_id,
        })),
      );
    }
  });

  it("has no event if its transaction is undone", async () => {
    const outbox = open([consumer("statistics")]);
    const accountId = await createAccount(database);
    const failure = database.transaction().execute(async (transaction) => {
      await outbox.publish(transaction, {
        name: "game_session.settled",
        version: 1,
        occurredAt: clock.now(),
        accountId,
        payload: describeSettlement(clock.now(), clock.now()),
      });
      throw new Error("Granting the XP failed");
    });
    await expect(failure).rejects.toThrow("Granting the XP failed");
    expect(await readEvents()).toEqual([]);
    expect(await isPending()).toBe(false);
  });

  it("belongs to the month of its charge, also if it follows in the next one", async () => {
    const outbox = open([consumer("statistics"), consumer("quests")]);
    const chargedAt = new Date("2027-01-31T23:59:59.999Z");
    const settledAt = new Date("2027-02-01T00:01:30.000Z");
    clock = createClock(settledAt.toISOString());
    const accountId = await createAccount(database);
    await database.transaction().execute((transaction) =>
      outbox.publish(transaction, {
        name: "game_session.settled",
        version: 1,
        occurredAt: chargedAt,
        accountId,
        payload: describeSettlement(chargedAt, settledAt),
      }),
    );
    const [event] = await readEvents();
    expect(event?.occurred_at).toEqual(chargedAt);
    expect(event?.payload).toMatchObject({ settledAt: settledAt.toISOString() });

    // January waits for both consumers, and an earlier month for nothing.
    const endOfJanuary = new Date("2027-02-01T00:00:00.000Z");
    expect(await isPending(endOfJanuary)).toBe(true);
    expect(await isPending(chargedAt)).toBe(false);
    start(outbox);
    await eventually(async () => expect(await isPending(endOfJanuary)).toBe(false));
    expect(await readEffects(database, "statistics")).toHaveLength(1);
    expect(await readEffects(database, "quests")).toHaveLength(1);
  });
});

// [test:game-sessions/fr-019-consumer#1]
it("repeats an event for the one of two consumers that fails ten times, and raises one alarm", async () => {
  let isBroken = true;
  const outbox = start(
    open([
      consumer("statistics"),
      consumer("quests", () => {
        if (isBroken) throw new Error("The database refuses the row");
      }),
    ]),
  );
  const accountId = await createAccount(database);
  await settle(outbox, accountId);
  await untilAttempts("quests", 1);
  // The next event of the same account reaches the other consumer only.
  await settle(outbox, accountId);
  await eventually(async () => expect(await readEffects(database, "statistics")).toHaveLength(2));

  const pauses = [1, 2, 4, 8, 16, 30, 30, 30, 30, 30];
  for (const [index, seconds] of pauses.entries()) {
    await untilAttempts("quests", index + 1);
    const [first, second] = await readDeliveries("quests");
    expect(first?.next_attempt_at).toEqual(new Date(clock.now().getTime() + seconds * SECOND));
    expect(second?.attempts).toBe(0);
    expect(log.filter(({ level }) => level >= 50)).toEqual([]);
    clock.advance(seconds * SECOND);
    outbox.wake();
  }
  await untilAttempts("quests", 11);
  await eventually(() => expect(log.filter(({ attempts }) => attempts === 11)).toHaveLength(1));
  expect(await readEffects(database, "quests")).toEqual([]);
  expect(log.filter(({ level }) => level >= 50)).toEqual([
    expect.objectContaining({ consumer: "quests", attempts: 10 }),
  ]);
  expect(JSON.stringify(log)).not.toContain(accountId);

  // Nothing was dropped, and the order is kept.
  isBroken = false;
  clock.advance(30 * SECOND);
  outbox.wake();
  await untilNothingIsPending();
  const events = await readEvents();
  for (const name of ["statistics", "quests"]) {
    const effects = await readEffects(database, name);
    expect(effects.map(({ eventId }) => eventId)).toEqual(events.map(({ id }) => id));
  }
  expect(log.filter(({ level }) => level >= 50)).toHaveLength(1);
});

describe("The end of the process", () => {
  type End = "before the commit" | "after the commit" | "never";

  function run(ends: End): ChildProcess {
    const child = spawn(process.execPath, [FRAGILE], {
      env: { DATABASE_URL: server.url, NOW: clock.now().toISOString(), ENDS: ends },
      stdio: ["ignore", "pipe", "inherit"],
    });
    createInterface({ input: child.stdout }).on("line", (line) => log.push(JSON.parse(line)));
    return child;
  }

  const whileRunning = async (ends: End, wait: () => Promise<unknown>) => {
    const child = run(ends);
    const closed = once(child, "close");
    try {
      await wait();
    } finally {
      child.kill("SIGKILL");
      await closed;
    }
  };

  // [test:game-sessions/fr-019-crash#1]
  it("is counted each time a consumer causes it, and other accounts are not affected", async () => {
    // Only publishes. The processes deliver.
    const outbox = open([consumer("fragile")]);
    const [fatal, other] = [await createAccount(database), await createAccount(database)];
    await settle(outbox, fatal, FATAL_SCORE);
    const pauses = [1, 2, 4, 8, 16, 30, 30, 30, 30, 30, 30];

    for (const [index, seconds] of pauses.entries()) {
      await settle(outbox, other);
      await untilItEnds(run("before the commit"));
      const [delivery] = await readDeliveries("fragile");
      expect(delivery).toMatchObject({ account_id: fatal, attempts: index + 1, consumed_at: null });
      expect(log.filter(({ level }) => level >= 50)).toHaveLength(index < 10 ? 0 : 1);
      // Each event of the other account was delivered before the process ended.
      expect(await readEffects(database, "fragile")).toHaveLength(index + 1);
      clock.advance(seconds * SECOND);
    }
    expect(log.find(({ level }) => level >= 50)).toMatchObject({
      consumer: "fragile",
      attempts: 10,
    });

    // The effect that every one of these processes had begun is there only once.
    await whileRunning("never", untilNothingIsPending);
    const effects = await readEffects(database, "fragile");
    expect(effects.filter(({ accountId }) => accountId === fatal)).toHaveLength(1);
    expect(effects.filter(({ accountId }) => accountId === other)).toHaveLength(11);
    expect(new Set(effects.map(({ eventId }) => eventId)).size).toBe(12);
  });

  it("does not shorten the pause for the next process", async () => {
    const outbox = open([consumer("fragile")]);
    const [fatal, other] = [await createAccount(database), await createAccount(database)];
    await settle(outbox, fatal, FATAL_SCORE);
    await untilItEnds(run("before the commit"));
    clock.advance(SECOND - 1);
    await settle(outbox, other);
    await whileRunning("before the commit", () =>
      eventually(async () => expect(await readEffects(database, "fragile")).toHaveLength(1)),
    );
    expect((await readDeliveries("fragile")).map(({ attempts }) => attempts)).toEqual([1, 1]);
    expect((await readEffects(database, "fragile"))[0]?.accountId).toBe(other);
  });

  it("does not repeat an effect that was committed before", async () => {
    const outbox = open([consumer("fragile")]);
    await settle(outbox, await createAccount(database), FATAL_SCORE);
    await untilItEnds(run("after the commit"));
    expect(await isPending()).toBe(false);

    clock.advance(3600 * SECOND);
    await settle(outbox, await createAccount(database));
    await whileRunning("after the commit", untilNothingIsPending);
    expect(await readEffects(database, "fragile")).toHaveLength(2);
  });

  it("undoes the effect if only the connection is lost", async () => {
    let hasLostConnection = false;
    const pool = server.connect();
    const outbox = open(
      [
        {
          name: "statistics",
          events: ["game_session.settled"],
          handle: async (transaction, { id }, accountId) => {
            await recordEffect(transaction, { consumer: "statistics", eventId: id, accountId });
            if (hasLostConnection) return;
            hasLostConnection = true;
            const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(
              transaction,
            );
            await sql`select pg_terminate_backend(${rows[0]?.pid})`.execute(database);
          },
        },
      ],
      clock.now,
      pool,
    );
    await settle(start(outbox), await createAccount(database));
    await eventually(() => expect(log.map(({ msg }) => msg)).toContain("a delivery failed"));
    expect(await readEffects(database, "statistics")).toEqual([]);
    clock.advance(SECOND);
    await untilNothingIsPending();
    expect(await readEffects(database, "statistics")).toHaveLength(1);
  });
});

describe("Several processes", () => {
  it("have each effect once and in the order of its account, whatever fails between them", async () => {
    const step = record({
      account: integer({ min: 0, max: 2 }),
      failures: integer({ min: 0, max: 3 }),
    });
    const pools = [server.connect(), server.connect()];
    const accounts = await Promise.all([1, 2, 3].map(() => createAccount(database)));

    await check(
      asyncProperty(array(step, { minLength: 1, maxLength: 12 }), async (steps) => {
        await sql`truncate platform.outbox_event cascade`.execute(database);
        await sql`truncate public.effect`.execute(database);
        const failures = new Map<string, number>();
        const names = ["statistics", "quests"];
        const consumers = names.map((name) =>
          consumer(name, ({ id, payload }) => {
            const failed = failures.get(name + id) ?? 0;
            failures.set(name + id, failed + 1);
            const { score } = z.object({ score: z.number() }).parse(payload);
            if (failed < score) throw new Error("Planned");
          }),
        );
        const outboxes = pools.map((pool) => open(consumers, nowInAMinute, pool));
        for (const outbox of outboxes) outbox.start();
        await Promise.all(
          steps.map(({ account, failures: score }, index) =>
            settle(outboxes[index % 2] ?? open([]), accounts[account] ?? "", score),
          ),
        );
        await untilNothingIsPending();
        await Promise.all(outboxes.map((outbox) => outbox.stop()));

        const events = await readEvents();
        expect(events).toHaveLength(steps.length);
        for (const name of names) {
          const effects = await readEffects(database, name);
          for (const accountId of accounts) {
            const own = events.filter((event) => event.account_id === accountId);
            const seen = effects.filter((effect) => effect.accountId === accountId);
            expect(seen.map(({ eventId }) => eventId)).toEqual(own.map(({ id }) => id));
          }
        }
      }),
      { numRuns: 25 },
    );
  });

  it("need one attempt for each delivery, although all of them look at the same time", async () => {
    // The clock stands still, so a delivery that was taken and not made would stay open.
    const consumers = [consumer("statistics"), consumer("quests")];
    const outboxes = [start(open(consumers)), start(open(consumers, clock.now, server.connect()))];
    const accounts = await Promise.all(Array.from({ length: 20 }, () => createAccount(database)));
    await Promise.all(
      [...accounts, ...accounts, ...accounts].map((accountId, index) =>
        settle(outboxes[index % 2] ?? open([]), accountId),
      ),
    );
    await untilNothingIsPending();
    for (const { name } of consumers) {
      const deliveries = await readDeliveries(name);
      expect(deliveries.map(({ attempts }) => attempts)).toEqual(Array(60).fill(1));
      expect(await readEffects(database, name)).toHaveLength(60);
    }
  });

  it("do not take a delivery from one that is slower than the pause", async () => {
    const { waiting, isHandling, goOn } = waitingConsumer("statistics");
    const slow = start(open([waiting]));
    const accountId = await createAccount(database);
    await settle(slow, accountId);
    await isHandling;
    // What follows for the same account has to wait as well.
    await settle(slow, accountId);
    // Its other places would look for work too. Whatever comes now is for the fast one, and the slow delivery goes on.
    const slowEnds = slow.stop();

    clock.advance(3600 * SECOND);
    const handled: (string | null)[] = [];
    const other = await createAccount(database);
    const fast = open([consumer("statistics", (_, id) => void handled.push(id))]);
    start(fast);
    await settle(fast, other);
    await eventually(() => expect(handled).toEqual([other]));

    goOn();
    await slowEnds;
    await untilNothingIsPending();
    const effects = await readEffects(database, "statistics");
    const events = await readEvents();
    expect(events).toHaveLength(3);
    expect(effects).toHaveLength(3);
    expect(new Set(effects.map(({ eventId }) => eventId))).toEqual(
      new Set(events.map(({ id }) => id)),
    );
  });

  it("deliver an event that was stored first and committed last", async () => {
    const outbox = start(open([consumer("statistics")]));
    const [first, second] = [await createAccount(database), await createAccount(database)];
    await database.transaction().execute(async (transaction) => {
      await outbox.publish(transaction, {
        name: "game_session.settled",
        version: 1,
        occurredAt: clock.now(),
        accountId: first,
        payload: describeSettlement(clock.now(), clock.now()),
      });
      await settle(outbox, second);
      await eventually(async () =>
        expect(await readEffects(database, "statistics")).toHaveLength(1),
      );
    });
    await eventually(async () => expect(await readEffects(database, "statistics")).toHaveLength(2));
    const effects = await readEffects(database, "statistics");
    expect(effects.map(({ accountId }) => accountId)).toEqual([second, first]);
  });
});

describe("An event about several accounts", () => {
  it("is a delivery of its own for each of them, or one without an account", async () => {
    const accounts = await Promise.all([1, 2, 3].map(() => createAccount(database)));
    const broken = accounts[1];
    let isBroken = true;
    const failing = consumer("tournaments", (_, accountId) => {
      if (isBroken && accountId === broken) throw new Error("Planned");
    });
    const outbox = start(
      open([
        { ...failing, events: ["test.closed"], accountsOf },
        { ...consumer("history"), events: ["test.closed"] },
      ]),
    );
    await closeFor(outbox, [...accounts, ...accounts]);
    await eventually(async () => {
      expect(await readEffects(database, "tournaments")).toHaveLength(2);
      expect(await readEffects(database, "history")).toHaveLength(1);
    });
    expect((await readEffects(database, "history"))[0]?.accountId).toBeNull();
    // The event counts as processed when all of its accounts are done.
    expect(await isPending()).toBe(true);

    isBroken = false;
    clock.advance(SECOND);
    outbox.wake();
    await untilNothingIsPending();
    const effects = await readEffects(database, "tournaments");
    expect(effects).toHaveLength(3);
    expect(new Set(effects.map(({ accountId }) => accountId))).toEqual(new Set(accounts));
  });

  it("has no delivery if it names nobody", async () => {
    const outbox = open([{ ...consumer("tournaments"), events: ["test.closed"], accountsOf }]);
    await closeFor(outbox, []);
    expect(await readEvents()).toHaveLength(1);
    expect(await isPending()).toBe(false);
  });

  it("leaves places for the events of single players", async () => {
    const goOn = createGate();
    let waiting = 0;
    const outbox = start(
      open([
        {
          name: "tournaments",
          events: ["test.closed"],
          accountsOf,
          handle: () => {
            waiting += 1;
            return goOn.promise;
          },
        },
        consumer("statistics"),
      ]),
    );
    const accounts = await Promise.all([1, 2, 3, 4, 5].map(() => createAccount(database)));
    await closeFor(outbox, accounts);
    outbox.wake();
    await eventually(() => expect(waiting).toBe(2));
    await settle(outbox, await createAccount(database));
    await eventually(async () => expect(await readEffects(database, "statistics")).toHaveLength(1));
    expect(waiting).toBe(2);
    goOn.resolve();
    await untilNothingIsPending();
    expect(waiting).toBe(5);
  });
});

describe("A consumer", () => {
  it("can publish what follows, together with its effect", async () => {
    let isBroken = true;
    const outbox: Outbox = open([
      {
        name: "progression",
        events: ["game_session.settled"],
        handle: async (transaction, { occurredAt }, accountId) => {
          await outbox.publish(transaction, {
            name: "test.closed",
            version: 1,
            occurredAt,
            accountId,
            payload: { accountIds: [] },
          });
          if (isBroken) throw new Error("Planned");
        },
      },
      { ...consumer("history"), events: ["test.closed"] },
    ]);
    await settle(start(outbox), await createAccount(database));
    await untilAttempts("progression", 1);
    expect(await readEvents()).toHaveLength(1);
    isBroken = false;
    clock.advance(SECOND);
    await untilNothingIsPending();
    expect((await readEvents()).map(({ name }) => name)).toEqual([
      "game_session.settled",
      "test.closed",
    ]);
    expect(await readEffects(database, "history")).toHaveLength(1);
  });

  it("can update a copy after the commit, and the event is not repeated if this fails", async () => {
    const visible: number[] = [];
    const outbox = open([
      {
        name: "leaderboards",
        events: ["game_session.settled"],
        handle: async (transaction, { id }, accountId) => {
          await recordEffect(transaction, { consumer: "leaderboards", eventId: id, accountId });
          return async () => {
            visible.push((await readEffects(database, "leaderboards")).length);
            throw new Error("Valkey is down");
          };
        },
      },
    ]);
    await settle(start(outbox), await createAccount(database));
    await eventually(() => expect(visible).toEqual([1]));
    expect(await isPending()).toBe(false);
    clock.advance(3600 * SECOND);
    await settle(outbox, await createAccount(database));
    await eventually(() => expect(visible).toEqual([1, 2]));
  });

  it("is waited for when the process stops, and gets nothing afterwards", async () => {
    const { waiting, isHandling, goOn } = waitingConsumer("statistics");
    const outbox = open([waiting]);
    outbox.start();
    const accountId = await createAccount(database);
    await settle(outbox, accountId);
    await isHandling;
    await settle(outbox, accountId);
    const stopped = outbox.stop();
    goOn();
    await stopped;
    expect(await readEffects(database, "statistics")).toHaveLength(1);
    expect((await readDeliveries("statistics"))[1]?.attempts).toBe(0);
  });

  it("needs a name of its own and an event that exists", () => {
    const outbox = open([consumer("statistics")]);
    expect(() => outbox.subscribe(consumer("statistics"))).toThrow("statistics");
    expect(() => outbox.subscribe({ ...consumer("other"), events: ["game.over"] })).toThrow(
      "game.over",
    );
  });
});

it.each([
  ["an unknown name", { name: "game.over" }, "game.over"],
  ["an unknown version", { version: 2 }, "version 2"],
  ["a payload that does not fit", { payload: { score: 1 } }, "gameSessionId"],
  ["no real account", { accountId: "nobody" }, "accountId"],
])("stores no event with %s", async (_, change, message) => {
  const outbox = open([consumer("statistics")]);
  const event = {
    name: "game_session.settled",
    version: 1,
    occurredAt: clock.now(),
    accountId: await createAccount(database),
    payload: describeSettlement(clock.now(), clock.now()),
    ...change,
  };
  await expect(
    database.transaction().execute((transaction) => outbox.publish(transaction, event)),
  ).rejects.toThrow(message);
  expect(await readEvents()).toEqual([]);
});

it("removes an event 90 days after its last delivery, or after it was stored without one", async () => {
  const DAY = 24 * 3600 * SECOND;
  let isBroken = true;
  const consumers = [
    consumer("statistics"),
    consumer("quests", () => {
      if (isBroken) throw new Error("Planned");
    }),
  ];
  const outbox = open(consumers);
  outbox.start();
  await settle(outbox, await createAccount(database));
  await closeFor(outbox, []);
  await untilAttempts("quests", 1);
  await outbox.stop();

  // The removal runs at each start, and a stop waits for it.
  const restart = async () => {
    const next = open(consumers);
    next.start();
    await next.stop();
    return (await readEvents()).map(({ name }) => name);
  };
  clock.advance(90 * DAY - 1);
  expect(await restart()).toEqual(["game_session.settled", "test.closed"]);
  clock.advance(1);
  expect(await restart()).toEqual(["game_session.settled"]);

  isBroken = false;
  clock.advance(60 * SECOND);
  start(open(consumers));
  await untilNothingIsPending();
  clock.advance(90 * DAY - 1);
  expect(await restart()).toEqual(["game_session.settled"]);
  clock.advance(1);
  expect(await restart()).toEqual([]);
  expect(await readDeliveries("statistics")).toEqual([]);
});
