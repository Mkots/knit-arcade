import type { TournamentState } from "@knit-arcade/contracts";
import { z } from "zod";

/** What the table keeps. Whether an open tournament is scheduled, running or closing follows from the clock. */
export const storedStateSchema = z.enum(["open", "closing", "finalized", "cancelled"]);

export interface Window {
  readonly startsAt: Date;
  /** Not a part of the window. */
  readonly endsAt: Date;
}

export function isWithin({ startsAt, endsAt }: Window, instant: Date): boolean {
  return startsAt <= instant && instant < endsAt;
}

/** The state that everybody sees, which is right at any instant without waiting for the closing. */
export function describeState(
  { state, ...window }: Window & { readonly state: z.infer<typeof storedStateSchema> },
  now: Date,
): TournamentState {
  if (state !== "open") return state;
  if (now < window.startsAt) return "scheduled";
  return isWithin(window, now) ? "running" : "closing";
}
