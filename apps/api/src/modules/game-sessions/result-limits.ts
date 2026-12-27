import { sessionResultReportSchema } from "@knit-arcade/contracts";
import { z } from "zod";

import type { LockedSession } from "./sessions.ts";

/**
 * The form of a result, without the rules that decide whether it is plausible. A report that only breaks a rule is an invalid
 * result, and not an invalid request.
 */
export const resultFormSchema = sessionResultReportSchema.extend({
  outcome: z.string(),
  score: z.number(),
  performance: z.number(),
  continuesApplied: z.number(),
});

export type ResultForm = z.infer<typeof resultFormSchema>;
type AcceptedResult = z.infer<typeof sessionResultReportSchema>;

/** Returns the result if it can be true for this session, by the limits that were copied at the charge. */
// [impl:game-sessions/fr-013#1]
export function acceptResult(
  report: ResultForm,
  session: Pick<LockedSession, "continues" | "started_at" | "max_score" | "min_duration_seconds">,
  now: Date,
): AcceptedResult | undefined {
  const { data: result } = sessionResultReportSchema.safeParse(report);
  if (result === undefined) return undefined;
  if (result.score > session.max_score) return undefined;
  if (result.continuesApplied > session.continues.length) return undefined;
  const playedMs = now.getTime() - (session.started_at?.getTime() ?? now.getTime());
  const isTooShort = playedMs < session.min_duration_seconds * 1000;
  return result.outcome === "completed" && isTooShort ? undefined : result;
}
