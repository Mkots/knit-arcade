import { z } from "zod";

/** The rights that a game can ask for. Each one stands for a group of functions. */
export const capabilitySchema = z.enum([
  "diagnostics",
  "play",
  "purchases",
  "storage",
  "progress",
  "preferences",
]);

export type Capability = z.infer<typeof capabilitySchema>;

/** What a game asked for, limited to what its manifest declares and this version knows. */
export function grantCapabilities(
  requested: readonly string[],
  declared: readonly string[],
): Capability[] {
  return capabilitySchema.options.filter(
    (capability) => requested.includes(capability) && declared.includes(capability),
  );
}
