import { z } from "zod";

/** The version of the rules, which the client has to match in its first number. */
export const METEOR_RUSH_VERSION = "1.0.0";

/** The measures that the picture of the client shares with the rules, in units of the field. */
export const FIELD = { width: 360, height: 640 } as const;
export const SHIP = { radius: 14, y: 592, startX: 180 } as const;
export const METEOR_RADIUS = 18;
export const STAR_RADIUS = 12;

/** The score of a complete run with every star. */
export const HIGHEST_SCORE = 2400;

/** An intent of the player, and never a result. */
export const meteorCommandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("target"), x: z.number() }),
  z.object({ kind: z.literal("stop") }),
]);

const objectSchema = z.object({ id: z.int(), x: z.number(), y: z.number() });

/** What a player may see. */
export const meteorViewSchema = z.object({
  /** The present step, and those of a complete run. A second has 20. */
  step: z.int(),
  steps: z.int(),
  lives: z.int(),
  score: z.int(),
  /** The highest score that is still possible. */
  reachable: z.int(),
  isProtected: z.boolean(),
  ship: z.object({ x: z.number() }),
  meteors: z.array(objectSchema),
  stars: z.array(objectSchema),
  /** Lost lives. The number only grows, so a client that missed a state notices a hit as well. */
  hits: z.int(),
  /** Collected stars. */
  collected: z.int(),
});

export type MeteorCommand = z.infer<typeof meteorCommandSchema>;
export type MeteorView = z.infer<typeof meteorViewSchema>;
