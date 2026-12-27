import { type GameSession, stakeSchema } from "@knit-arcade/contracts";
import { z } from "zod";

const launchChoiceSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("demo") }),
  z.strictObject({
    mode: z.literal("paid"),
    stake: stakeSchema,
    tournamentId: z.uuid().optional(),
    /** Made once when the visitor confirms, so that repeating the start charges nothing. */
    operationKey: z.uuid(),
  }),
]);

/** How a visitor wants to play. The launch panel puts it into the history entry of the play page, and never into the address. */
export type LaunchChoice = z.infer<typeof launchChoiceSchema>;
type PaidChoice = Extract<LaunchChoice, { mode: "paid" }>;

declare module "@tanstack/react-router" {
  interface HistoryState {
    readonly launch?: LaunchChoice;
  }
}

const stateSchema = z.object({ launch: launchChoiceSchema });

/** Reads the choice from the state of the history entry. An invalid one counts as missing. */
export function readLaunchChoice(state: unknown): LaunchChoice | undefined {
  return stateSchema.safeParse(state).data?.launch;
}

/** Where the game is registered, or that nobody can start it any more. */
export type GameSource = "catalog" | "file" | "withdrawn";

interface Situation {
  readonly gameId: string;
  readonly source: GameSource;
  readonly choice: LaunchChoice | undefined;
  /** The open paid session of the visitor, whatever its game is. */
  readonly session: GameSession | undefined;
}

export type Launch =
  | { readonly kind: "resume"; readonly session: GameSession }
  | { readonly kind: "paid"; readonly choice: PaidChoice }
  | { readonly kind: "demo" }
  /** The visitor chooses there. */
  | { readonly kind: "game_page" }
  | { readonly kind: "withdrawn" };

export function decideLaunch({ gameId, source, choice, session }: Situation): Launch {
  const isWithdrawn = source === "withdrawn";
  if (choice?.mode === "demo") return { kind: isWithdrawn ? "withdrawn" : "demo" };
  if (session?.game.id === gameId) return { kind: "resume", session };
  if (isWithdrawn) return { kind: "withdrawn" };
  if (choice !== undefined) return { kind: "paid", choice };
  return { kind: source === "file" ? "demo" : "game_page" };
}
