import { z } from "zod";

const ticketSchema = z.string().min(1);

const helloSchema = z.object({
  type: z.literal("hello"),
  gameId: z.string().regex(/^[a-z\d]+(?:-[a-z\d]+)*$/),
  /** The version of the game client. */
  clientVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
});

/** What the page sends. The game itself never speaks to the Game Server. */
export const clientMessageSchema = z.discriminatedUnion("type", [
  z.discriminatedUnion("mode", [
    helloSchema.extend({ mode: z.literal("demo"), ticket: z.undefined().optional() }),
    helloSchema.extend({ mode: z.literal("paid"), ticket: ticketSchema }),
  ]),
  z.object({
    type: z.literal("command"),
    seq: z.int().positive(),
    /** Only the module of the game understands it. */
    body: z.unknown().refine((body) => body !== undefined, "Must have a value"),
  }),
  z.object({ type: z.literal("continue"), ticket: ticketSchema }),
  z.object({ type: z.literal("exit") }),
  z.object({ type: z.literal("ping") }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type Hello = Extract<ClientMessage, { type: "hello" }>;
