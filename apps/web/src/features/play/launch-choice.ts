import { stakeSchema } from "@knit-arcade/contracts";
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

declare module "@tanstack/react-router" {
  interface HistoryState {
    readonly launch?: LaunchChoice;
  }
}
