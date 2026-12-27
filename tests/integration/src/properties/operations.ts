import { randomUUID } from "node:crypto";

import { questsSchema, startedGameSessionSchema as startedSchema } from "@knit-arcade/contracts";
import {
  type Arbitrary,
  array,
  boolean,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  record,
} from "fast-check";

import { describePayout } from "../wallet/fixture.ts";
import { type Arcade, GAMES, RARITIES } from "./arcade.ts";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const PRICES = { common: 1500, rare: 5000, epic: 15_000 } as const;
const MOST_PLAYERS = 4;
/** The length that the specification wants. */
export const MOST_OPERATIONS = 50;

/** The player with this number, counted around if there are fewer. */
const player = nat(MOST_PLAYERS - 1);
const performance = oneof(nat(1000), constantFrom(0, 500, 1000));
const continues = nat(2);

const often = <Value>(weight: number, arbitrary: Arbitrary<Value>) => ({ weight, arbitrary });

/** One operation of a player, of an administrator, of the platform or of time. Every owner of FR-004 has its own ones here. */
const operation = oneof(
  // 007 game-sessions, and through its events 009, 011, 012, 013, 016
  often(
    12,
    record({
      about: constant("session"),
      name: constant("play"),
      player,
      performance,
      continues,
      /** How many of the bought continues the game applied. */
      applied: nat(2),
      stake: constantFrom(10, 20, 50, 100),
      game: nat(GAMES.length - 1),
      isAttempt: boolean(),
    }),
  ),
  often(
    2,
    record({
      about: constant("session"),
      name: constantFrom("begin"),
      player,
      isAttempt: boolean(),
      continues,
    }),
  ),
  often(2, record({ about: constant("session"), name: constant("settle"), player, performance })),
  often(
    2,
    record({ about: constant("session"), name: constantFrom("fail", "cancel session"), player }),
  ),
  often(
    8,
    record({
      about: constant("something that exists"),
      name: constant("repeat the last one"),
      player,
    }),
  ),
  // 008 wallet
  often(1, record({ about: constant("request"), name: constant("refill"), player })),
  often(1, record({ about: constant("account"), name: constant("email bonus"), player })),
  often(
    4,
    record({
      about: constant("request"),
      name: constant("adjustment"),
      player,
      currency: constantFrom("stitches", "stitches", "beads"),
      amount: integer({ min: 1, max: 12_000 }),
      isRemoval: oneof(constant(false), constant(false), boolean()),
    }),
  ),
  // 010 currency-exchange
  often(
    3,
    record({
      about: constant("request"),
      name: constant("exchange"),
      player,
      hundreds: integer({ min: 1, max: 100 }),
    }),
  ),
  // 013 daily-quests
  often(
    2,
    record({
      about: constant("something that exists"),
      name: constant("replace a quest"),
      player,
      quest: nat(2),
    }),
  ),
  // 014 daily-rewards
  often(4, record({ about: constant("request"), name: constant("claim"), player })),
  often(
    4,
    record({
      about: constant("request"),
      name: constant("buy back"),
      player,
      daysAgo: integer({ min: 1, max: 6 }),
    }),
  ),
  // 015 shop
  often(
    3,
    record({
      about: constant("request"),
      name: constant("purchase"),
      player,
      item: nat(RARITIES.length - 1),
    }),
  ),
  // 021 tournaments
  often(
    3,
    record({
      name: constant("open a tournament"),
      price: constantFrom(50, 100, 200),
      hours: integer({ min: 1, max: 48 }),
    }),
  ),
  often(
    8,
    record({
      about: constant("something that exists"),
      name: constant("enter"),
      player,
      tournament: nat(1),
    }),
  ),
  often(3, record({ name: constant("close tournaments") })),
  often(1, record({ name: constant("cancel a tournament") })),
  // 026 seasons
  often(3, record({ name: constant("close seasons") })),
  // Time, the work of the platform, and players who leave
  often(4, record({ name: constant("wait"), minutes: integer({ min: 1, max: 30 }) })),
  often(4, record({ name: constant("wait"), minutes: integer({ min: 1, max: 30 * 60 }) })),
  often(6, record({ name: constant("process events") })),
  often(2, record({ name: constant("rebuild the ranking") })),
  often(
    1,
    record({ about: constant("account"), name: constantFrom("block", "close account"), player }),
  ),
);
type Operation = typeof operation extends Arbitrary<infer Value> ? Value : never;
type PlayerOperation = Extract<Operation, { readonly player: number }>;

/** Some players, and at most so many operations. */
export const describeCourses = (maxLength: number) =>
  record({
    players: integer({ min: 2, max: MOST_PLAYERS }),
    operations: array(operation, { maxLength, size: "max" }),
  });

type Server = ReturnType<Arcade["createServer"]>;
type Result = Parameters<Server["result"]>[0];

interface Answer {
  readonly status: number;
  readonly body?: unknown;
}

/** Sends a request, and the same one again if it is called again. */
type Send = () => Promise<Answer>;

interface Player {
  readonly id: string;
  isGone: boolean;
  isBlocked: boolean;
  /** The session that the player has not ended. */
  open: { readonly id: string; readonly server: Server; readonly bought: number } | undefined;
  last: { readonly send: Send; isDone: boolean } | undefined;
}

interface Course {
  readonly arcade: Arcade;
  readonly players: readonly Player[];
  /** The newest one last. */
  readonly tournaments: string[];
  /** How the platform settles a session. The test of a defect passes a broken one. */
  readonly settle: Settle;
}

/** Reports a result, or reports it again if the identifier is the same. */
type Settle = (
  arcade: Arcade,
  session: { readonly playerId: string; readonly server: Server; readonly resultId: string },
  result: Result,
) => Promise<Answer>;

export const settleOnce: Settle = (_, { server, resultId }, result) =>
  server.result(result, resultId);

/** The defect of the specification: a repeated result is paid again, because the payment ignores its key. */
export function createDefect(): Settle {
  const seen = new Set<string>();
  return async (arcade, session, result) => {
    const answer = await settleOnce(arcade, session, result);
    if (seen.has(session.resultId) && answer.status === 200) {
      await arcade.post(describePayout(session.playerId, 1));
    }
    seen.add(session.resultId);
    return answer;
  };
}

export async function startCourse(arcade: Arcade, count: number, settle: Settle): Promise<Course> {
  const players: Player[] = [];
  while (players.length < count) {
    players.push({
      id: await arcade.createPlayer(),
      isGone: false,
      isBlocked: false,
      open: undefined,
      last: undefined,
    });
  }
  return { arcade, players, tournaments: [], settle };
}

/** Carries out one operation. Whatever the rules refuse at the moment must change nothing, which the invariants show. */
export async function carryOut(course: Course, each: Operation): Promise<void> {
  const { arcade, players, tournaments } = course;
  if ("player" in each) {
    const acting = players[each.player % players.length];
    if (acting === undefined) throw new Error("There is no such player");
    return act(course, acting, each);
  }
  switch (each.name) {
    case "open a tournament":
      tournaments.push(await arcade.openTournament(each.price, each.hours));
      return undefined;
    case "close tournaments":
      return arcade.tournaments.close();
    case "cancel a tournament": {
      const newest = tournaments.at(-1);
      if (newest !== undefined) await arcade.cancelTournament(newest);
      return undefined;
    }
    case "close seasons":
      return arcade.closeSeasons();
    case "wait":
      return arcade.passTime(each.minutes * MINUTE_MS);
    case "process events":
      return arcade.processEvents();
    case "rebuild the ranking":
      // The one that grows follows the events.
      await arcade.processEvents();
      return compareRankings(arcade);
  }
}

/** Ends everything that is still open: sessions, tournaments, the events about them, and the season. */
export async function finish({ arcade }: Course): Promise<void> {
  // No tournament is longer, and no session.
  await arcade.passTime(2 * DAY_MS);
  await arcade.tournaments.close();
  await arcade.processEvents();
  await compareRankings(arcade);

  const now = arcade.clock();
  arcade.clock.moveTo(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1)));
  await arcade.closeAllSeasons();
}

async function compareRankings(arcade: Arcade): Promise<void> {
  const { grown, rebuilt } = await arcade.readRankings(arcade.clock().toISOString().slice(0, 7));
  const [step, whole] = [JSON.stringify(grown), JSON.stringify(rebuilt)];
  if (step !== whole) throw new Error(`The rebuilt ranking is ${whole} instead of ${step}`);
}

const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);

async function act(course: Course, acting: Player, each: PlayerOperation): Promise<void> {
  const { arcade } = course;
  switch (each.about) {
    case "session":
      return actInSession(course, acting, each);
    case "account":
      return changeAccount(arcade, acting, each.name);
    case "request":
      return send(acting, describeRequest(arcade, acting, each));
    case "something that exists":
      if (each.name === "enter") return enter(course, acting, each.tournament);
      if (each.name === "replace a quest") return replaceQuest(arcade, acting, each.quest);
      return repeat(arcade, acting);
  }
}

type About<Subject extends PlayerOperation["about"]> = Extract<
  PlayerOperation,
  { readonly about: Subject }
>;

async function actInSession(course: Course, acting: Player, each: About<"session">): Promise<void> {
  switch (each.name) {
    case "play":
    case "begin":
      return play(course, acting, each);
    case "settle":
      return settleOpen(course, acting, { performance: each.performance, continuesApplied: 0 });
    case "fail":
      if (acting.open !== undefined) requireOrder(await acting.open.server.failure());
      acting.open = undefined;
      return undefined;
    case "cancel session":
      return cancelSession(course.arcade, acting);
  }
}

/** What takes one request, with an operation key that stays the same for a repetition. */
function describeRequest(arcade: Arcade, { id }: Player, each: About<"request">): Send {
  const today = arcade.clock().getTime();
  switch (each.name) {
    case "refill":
      return post(arcade, id, "wallet/refill");
    case "adjustment": {
      const key = randomUUID();
      const amount = each.isRemoval ? -each.amount : each.amount;
      return async () => {
        const { status } = await arcade.adjust(id, each.currency, amount, key);
        return { status: status === "done" ? 200 : 409 };
      };
    }
    case "exchange":
      return post(arcade, id, "exchange", {
        stitches: each.hundreds * 100,
        beads: each.hundreds * 5,
      });
    case "claim":
      return post(arcade, id, `calendar/${dayOf(today)}/claim`);
    case "buy back":
      return post(arcade, id, `calendar/${dayOf(today - each.daysAgo * DAY_MS)}/buy-back`);
    case "purchase": {
      const price = PRICES[RARITIES[each.item] ?? "common"];
      return post(arcade, id, `shop/${arcade.items[each.item]}/purchase`, { price });
    }
  }
}

function post(arcade: Arcade, accountId: string, path: string, body: object = {}): Send {
  const key = randomUUID();
  return () => arcade.request("POST", `/v1/${path}`, { player: accountId, key, body });
}

/** Starts a session that nobody plays, and takes the stake back. */
async function cancelSession(arcade: Arcade, acting: Player): Promise<void> {
  if (acting.open !== undefined || acting.isGone) return;
  const started = await arcade.ask(acting.id);
  requireOrder(started);
  if (started.status !== 201) return;
  const { session } = startedSchema.parse(started.body);
  await send(acting, post(arcade, acting.id, `game-sessions/${session.id}/cancel`));
}

async function replaceQuest(arcade: Arcade, acting: Player, index: number): Promise<void> {
  const { status, body } = await arcade.request("GET", "/v1/quests", { player: acting.id });
  requireOrder({ status, body });
  const quest = status === 200 ? questsSchema.parse(body).quests[index] : undefined;
  if (quest === undefined) return;
  await send(acting, post(arcade, acting.id, `quests/${quest.id}/replace`));
}

async function changeAccount(
  arcade: Arcade,
  acting: Player,
  change: About<"account">["name"],
): Promise<void> {
  if (acting.isGone) return;
  if (change === "email bonus") await arcade.grantEmailBonus(acting.id);
  if (change === "block" && !acting.isBlocked) {
    acting.isBlocked = true;
    await arcade.block(acting.id);
  }
  if (change === "close account" && acting.open === undefined) {
    acting.isGone = await arcade.closeAccount(acting.id);
  }
}

/** Remembers what a player asked for, so that it can arrive again. */
async function send(acting: Player, request: Send): Promise<void> {
  const answer = await request();
  requireOrder(answer);
  acting.last = { send: request, isDone: answer.status < 300 };
}

/** What had its effect never has another one. What was refused is decided again. */
async function repeat(arcade: Arcade, acting: Player): Promise<void> {
  const { last, id } = acting;
  if (last === undefined) return;
  const before = last.isDone ? JSON.stringify(await arcade.readLedger(id)) : undefined;
  const answer = await last.send();
  requireOrder(answer);
  const isAccepted = answer.status < 300;
  if (before === undefined) {
    last.isDone = isAccepted;
    return;
  }
  if (!isAccepted && !acting.isGone && !acting.isBlocked) {
    throw new Error(`A repetition was refused: ${JSON.stringify(answer.body)}`);
  }
  if (JSON.stringify(await arcade.readLedger(id)) !== before) {
    throw new Error("A repetition had an effect");
  }
}

/** A refusal is an answer. Anything else is a defect of the platform. */
function requireOrder({ status, body }: Answer): void {
  if (status >= 500) throw new Error(`The platform answered ${status}: ${JSON.stringify(body)}`);
}

async function enter(course: Course, acting: Player, back: number): Promise<void> {
  const { arcade, tournaments } = course;
  const id = tournaments.at(-1 - back);
  if (id === undefined) return;
  const { entryBeads } = await arcade.readTournament(id);
  const body = { confirmedEntryBeads: entryBeads };
  await send(acting, post(arcade, acting.id, `tournaments/${id}/entry`, body));
}

type Play = Extract<PlayerOperation, { readonly name: "play" | "begin" }>;

/** Starts a session, buys continues, and ends it with a result unless it only begins. */
async function play(course: Course, acting: Player, each: Play): Promise<void> {
  const { arcade, tournaments } = course;
  if (acting.open !== undefined) return;
  const wish = each.name === "play" ? each : { stake: 50, game: 0 };
  const tournamentId = each.isAttempt ? (tournaments.at(-1) ?? null) : null;
  const choice = { gameId: GAMES[wish.game], stake: wish.stake, tournamentId };
  const key = randomUUID();
  let started = "";
  await send(acting, async () => {
    const answer = await arcade.ask(acting.id, choice, key);
    if (answer.status === 201) started = startedSchema.parse(answer.body).session.id;
    return answer;
  });
  if (started === "") return;
  const server = arcade.createServer(started);
  requireOrder(await server.start());
  let bought = 0;
  for (const number of [1, 2] as const) {
    if (number > each.continues) break;
    requireOrder(await server.askForOffer(number));
    const purchase = randomUUID();
    await send(acting, () => arcade.buyContinue(acting.id, started, number, purchase));
    if (acting.last?.isDone !== true) break;
    bought = number;
    await server.lease({ continuesApplied: number });
  }
  acting.open = { id: started, server, bought };
  if (each.name === "begin") return;
  const continuesApplied = Math.min(each.applied, bought);
  await settleOpen(course, acting, { performance: each.performance, continuesApplied });
}

async function settleOpen(
  { arcade, settle }: Course,
  acting: Player,
  result: { readonly performance: number; readonly continuesApplied: number },
): Promise<void> {
  const { open } = acting;
  if (open === undefined) return;
  acting.open = undefined;
  const session = { playerId: acting.id, server: open.server, resultId: randomUUID() };
  const score = 2 * result.performance;
  await send(acting, () => settle(arcade, session, { ...result, score }));
}
