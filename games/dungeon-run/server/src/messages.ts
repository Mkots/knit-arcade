import { z } from "zod";

/** The version of the rules, which the client has to match in its first number. */
export const DUNGEON_RUN_VERSION = "1.0.0";

const directionSchema = z.enum(["up", "right", "down", "left"]);

/** Everything a client can ask for. The rules decide what follows. */
export const commandSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("move"), direction: directionSchema }),
  z.strictObject({ kind: z.literal("wait") }),
]);

const coordinateSchema = z.int().min(0).max(6);
/** `x` grows to the right, and `y` downwards. */
const positionSchema = z.object({ x: coordinateSchema, y: coordinateSchema });
const monsterKindSchema = z.enum(["moth", "beetle"]);

const about = { number: z.int().positive(), monster: monsterKindSchema };

/** What happened in a turn. */
const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stepped"), direction: directionSchema }),
  z.object({ type: z.literal("waited") }),
  z.object({ type: z.literal("attacked"), ...about, isGone: z.boolean() }),
  z.object({ type: z.literal("chest_opened") }),
  z.object({ type: z.literal("floor_cleared") }),
  z.object({
    type: z.literal("monster_moved"),
    ...about,
    from: positionSchema,
    to: positionSchema,
  }),
  z.object({ type: z.literal("hurt"), ...about, damage: z.int().positive() }),
  z.object({ type: z.literal("defeated") }),
  z.object({ type: z.literal("completed") }),
  z.object({ type: z.literal("continued") }),
]);

/** What a client gets: the current floor, and nothing about the next ones. */
export const viewSchema = z.object({
  floor: z.int().min(1).max(5),
  health: z.int().min(0).max(10),
  score: z.int().min(0).max(1000),
  /** Opened chests of the whole run. */
  chests: z.int().min(0).max(5),
  turn: z.int().min(0),
  turnsLeft: z.int().min(0),
  secondsLeft: z.int().min(0),
  walls: z.array(positionSchema),
  entrance: positionSchema,
  stairs: positionSchema,
  chest: positionSchema,
  chestOpen: z.boolean(),
  hero: positionSchema,
  monsters: z.array(
    z.object({
      number: z.int().positive(),
      kind: monsterKindSchema,
      at: positionSchema,
      health: z.int().positive(),
      actsNext: z.boolean(),
    }),
  ),
  lastTurn: z.array(eventSchema),
  outcome: z.enum(["completed", "defeated"]).nullable(),
});

export type Direction = z.infer<typeof directionSchema>;
export type Command = z.infer<typeof commandSchema>;
export type Position = z.infer<typeof positionSchema>;
export type MonsterKind = z.infer<typeof monsterKindSchema>;
export type Event = z.infer<typeof eventSchema>;
export type View = z.infer<typeof viewSchema>;
