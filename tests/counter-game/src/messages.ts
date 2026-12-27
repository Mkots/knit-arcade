import { z } from "zod";

/** The version of the rules, which the client has to match in its first number. */
export const COUNTER_GAME_VERSION = "1.2.0";

/** Besides playing, a command can make the module fail in each way that the Game Server has to survive. */
export const counterCommandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("add"), amount: z.int().min(1).max(10) }),
  z.object({ kind: z.literal("lose") }),
  z.object({ kind: z.literal("win") }),
  z.object({ kind: z.literal("throw") }),
  z.object({ kind: z.literal("crash") }),
  z.object({ kind: z.literal("hang") }),
  z.object({ kind: z.literal("allocate") }),
  z.object({ kind: z.literal("buffer") }),
  z.object({ kind: z.literal("overrate") }),
]);

export const counterViewSchema = z.object({
  count: z.int(),
  steps: z.int(),
  /** A number that chance decides, so that a changed state is noticed. */
  luck: z.int(),
  phase: z.enum(["playing", "won", "lost"]),
});

export type CounterCommand = z.infer<typeof counterCommandSchema>;
export type CounterView = z.infer<typeof counterViewSchema>;
