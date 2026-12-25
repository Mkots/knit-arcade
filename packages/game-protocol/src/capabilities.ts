import { z } from "zod";

export const capabilitySchema = z.enum(["diagnostics"]);

export type Capability = z.infer<typeof capabilitySchema>;

/** The methods that a game can call after the handshake, with the capability that each one needs. */
export const METHOD_CAPABILITIES: ReadonlyMap<string, Capability> = new Map([
  ["diagnostics.ping", "diagnostics"],
]);

/** What a game asked for, limited to what its manifest declares and this version knows. */
export function grantCapabilities(
  requested: readonly string[],
  declared: readonly string[],
): Capability[] {
  return capabilitySchema.options.filter(
    (capability) => requested.includes(capability) && declared.includes(capability),
  );
}
