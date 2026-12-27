import { z } from "zod";

/** The version of the contract between the Game Server and the module of a game. */
export const GAME_MODULE_CONTRACT = 1;
/** The largest state, as JSON. */
export const MAX_STATE_BYTES = 262_144;
/** The steps in a second that divide it into whole milliseconds. */
const TICK_RATES: ReadonlySet<number> = new Set([1, 2, 4, 5, 8, 10, 20]);
const MAX_METRICS = 16;

export const statusSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("running") }),
  z.object({ kind: z.literal("completed") }),
  /** Whether a continue makes sense. It does not say that the player gets one. */
  z.object({ kind: z.literal("defeated"), continueAllowed: z.boolean() }),
]);

export const resultSchema = z.object({
  score: z.int().nonnegative(),
  performance: z.int().min(0).max(1000),
  metrics: z
    .record(z.string().regex(/^[a-z][a-zA-Z\d]{0,39}$/, "Must be in camelCase"), z.int())
    .refine((metrics) => Object.keys(metrics).length <= MAX_METRICS, "Must have at most 16 names"),
});

/** The code of a refused command. */
export const rejectionSchema = z.string().regex(/^[a-z][a-z\d]*(?:_[a-z\d]+)*$/);

/** What a module says about itself. */
export const moduleHeadSchema = z
  .object({
    contract: z.literal(GAME_MODULE_CONTRACT),
    gameId: z.string().regex(/^[a-z\d]+(?:-[a-z\d]+)*$/),
    version: z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/),
    tickRate: z
      .int()
      .refine((rate) => TICK_RATES.has(rate), "Must be 1, 2, 4, 5, 8, 10 or 20")
      .optional(),
    tick: z.unknown(),
  })
  .refine(
    ({ tickRate, tick }) => (tickRate === undefined) === (tick === undefined),
    "`tickRate` and `tick` exist together or not at all",
  );

export type GameStatus = z.infer<typeof statusSchema>;
export type GameResult = z.infer<typeof resultSchema>;

export interface GameTime {
  /** Whole milliseconds since `create`, without pauses. */
  readonly elapsedMs: number;
}

/**
 * The rules of one game. Every operation is a pure function: it never changes its arguments, never waits, and depends on
 * nothing but them. Returning the same `state` object says that nothing changed.
 */
export interface GameModule<State, Command, View> {
  readonly contract: typeof GAME_MODULE_CONTRACT;
  readonly gameId: string;
  readonly version: string;
  /** Steps in a second. */
  readonly tickRate?: number;
  readonly commandSchema: z.ZodType<Command>;
  readonly viewSchema: z.ZodType<View>;

  create(input: { readonly seed: string }): State;
  onCommand(
    state: State,
    command: Command,
    time: GameTime,
  ): { readonly state: State } | { readonly rejected: string };
  tick?(state: State, time: GameTime): State;
  status(state: State): GameStatus;
  /** Only what the player may know now. */
  view(state: State): View;
  /** Works in every state, because a player can leave at any time. */
  result(state: State): GameResult;
  continue(state: State): State;
}

/** A module whose game does not matter, as the Game Server sees it. */
export type AnyGameModule = GameModule<unknown, unknown, unknown>;
