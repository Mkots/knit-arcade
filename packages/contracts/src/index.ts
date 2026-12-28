import { z } from "zod";

export * from "./identity.ts";

export const livenessSchema = z.object({ status: z.literal("alive") });

export const dependencyStateSchema = z.enum(["up", "down"]);

export const readinessSchema = z.object({
  status: z.enum(["ready", "unavailable"]),
  dependencies: z.record(z.string(), dependencyStateSchema),
});

/** Whether the backend can serve. It does without the ephemeral store, so only the database counts. */
export const servingSchema = z.object({
  status: z.enum(["serving", "unavailable"]),
  dependencies: z.object({ database: dependencyStateSchema }),
});

export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    /** Described by the owner of the code. */
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export type Liveness = z.infer<typeof livenessSchema>;
export type DependencyState = z.infer<typeof dependencyStateSchema>;
export type Readiness = z.infer<typeof readinessSchema>;
export type Serving = z.infer<typeof servingSchema>;
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

export * from "./achievements.ts";
export * from "./admin-api.ts";
export * from "./cms-api.ts";
export * from "./content.ts";
export * from "./daily-quests.ts";
export * from "./daily-rewards.ts";
export * from "./domain-events.ts";
export * from "./exchange.ts";
export * from "./game-catalog.ts";
export * from "./game-sessions.ts";
export * from "./game-storage.ts";
export * from "./leaderboards.ts";
export * from "./loyalty.ts";
export * from "./permissions.ts";
export * from "./player-profile.ts";
export * from "./progression.ts";
export * from "./publications.ts";
export * from "./season.ts";
export * from "./session-reports.ts";
export * from "./settings-document.ts";
export * from "./shop.ts";
export * from "./tournaments.ts";
export * from "./wallet.ts";
export * from "./web-vitals.ts";
