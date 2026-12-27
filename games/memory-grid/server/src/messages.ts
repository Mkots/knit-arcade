import { z } from "zod";

/** The version of the rules. Its first number rises with every change that alters scores or that an old client cannot show. */
export const MEMORY_GRID_VERSION = "1.0.0";

export const CARDS = 16;
export const PAIRS = 8;
export const PLAY_SECONDS = 180;
export const MAX_SCORE = 1000;
export const PAIR_POINTS = 50;

/** Cards are counted from 1, row by row from the top left. */
const cardSchema = z.int().min(1).max(CARDS);
const motifSchema = z
  .int()
  .min(0)
  .max(PAIRS - 1);

export const commandSchema = z.object({ kind: z.literal("open"), card: cardSchema });

const lastTurnSchema = z.object({
  /** Rises with each selection that had an effect. */
  number: z.int().positive(),
  kind: z.enum(["opened", "pair", "mismatch"]),
  cards: z.array(cardSchema).min(1).max(2),
});

export const viewSchema = z.object({
  cards: z
    .array(
      z.discriminatedUnion("state", [
        z.object({ state: z.literal("closed") }),
        z.object({ state: z.literal("open"), motif: motifSchema }),
        z.object({ state: z.literal("found"), motif: motifSchema }),
      ]),
    )
    .length(CARDS),
  pairs: z.int().min(0).max(PAIRS),
  mismatches: z.int().nonnegative(),
  /** The number of mismatches that ends the attempt. */
  allowance: z.int().positive(),
  remainingSeconds: z.int().min(0).max(PLAY_SECONDS),
  score: z.int().min(0).max(MAX_SCORE),
  lastTurn: lastTurnSchema.nullable(),
});

export type MemoryGridCommand = z.infer<typeof commandSchema>;
export type MemoryGridView = z.infer<typeof viewSchema>;
export type CardView = MemoryGridView["cards"][number];
