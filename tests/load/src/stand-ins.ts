import { GAMES } from "./games.ts";
import { MEASURES } from "./limits.ts";
import type { RunRecord } from "./phases.ts";
import type { Player } from "./player.ts";
import type { OwnedSession } from "./population.ts";
import type { Measured } from "./report.ts";
import type { Phase, Sample } from "./samples.ts";

const game = GAMES[0];
if (game === undefined) throw new Error("There is no game");
const createPlayer = (cookie: string): Player => ({ cookie, game });
export const first = createPlayer("a");
const second = createPlayer("b");
export const idle = createPlayer("c");
const PLAYERS = [first, second, idle];

const phase = (from: number): Phase => ({ from, to: from + 1000 });
const answer = (at: number): Sample[] =>
  MEASURES.map((measure) => ({ measure, at, ms: 10, outcome: "answered" }));
export const play = (player: Player, chargedAt: number, rest = {}): OwnedSession => ({
  player,
  session: { id: `${player.cookie}-${chargedAt}`, chargedAt, startedAt: chargedAt + 100, ...rest },
});
export const demo = (refused: "demo_limit" | "connection_lost" | undefined, ms = 5) => ({
  at: 5000,
  ms,
  refused,
  connection: { send: () => {}, cut: () => {}, closed: Promise.resolve(undefined) },
});
export const read = (at: number, startedAt = "then") => ({
  service: "api",
  at,
  processors: 1,
  memory: 100,
  memoryLimit: 200,
  startedAt,
});

export const record: RunRecord = {
  players: PLAYERS,
  sessions: [
    play(first, 2000),
    play(second, 2100),
    ...PLAYERS.map((player) => play(player, 220_000)),
  ],
  steady: phase(0),
  burst: { releasedAt: 2000, players: [first, second] },
  afterBurst: phase(3000),
  overload: phase(5000),
  demos: [demo(undefined), demo("demo_limit")],
  afterOverload: phase(7000),
  kill: {
    at: 200_000,
    readyAt: 215_000,
    idle,
    closings: [{ id: "a", state: "refunded", closedAfterMs: 140_000 }],
  },
  recovered: phase(400_000),
};
/** A run in which every limit is met. */
export const good: Measured = {
  record,
  samples: [
    ...[0, 3000, 7000, 400_000].flatMap(answer),
    { measure: "start", at: 5000, ms: 20, outcome: "refused", code: "arena_full" },
  ],
  delays: [1, 2, 3],
  readings: [read(0), read(500), read(5000), read(5500)],
  breaches: 0,
  unknownSessions: 0,
};
