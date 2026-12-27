import { z } from "zod";

export const livenessSchema = z.object({ status: z.literal("alive") });

export const dependencyStateSchema = z.enum(["up", "down"]);

export const readinessSchema = z.object({
  status: z.enum(["ready", "unavailable"]),
  dependencies: z.record(z.string(), dependencyStateSchema),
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
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

export * from "./admin-api.ts";
export * from "./permissions.ts";
export * from "./publications.ts";
export * from "./settings-document.ts";
