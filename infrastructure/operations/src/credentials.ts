import { randomBytes } from "node:crypto";

import type { Pier } from "./pier.ts";

interface CredentialOptions {
  /** The names, with their number of random bytes. */
  readonly credentials: Readonly<Record<string, number>>;
  /** Hears each value before it is used, so that GitHub can hide it in every log. */
  readonly mask: (value: string) => void;
}

/** Creates the credentials that a stack lacks, and never touches one that exists. Returns the names of the new ones. */
// [impl:production-infrastructure/fr-004#2]
export async function ensureCredentials(
  pier: Pier,
  stackId: string,
  { credentials, mask }: CredentialOptions,
): Promise<string[]> {
  const environment = await pier.readEnvironment(stackId);
  for (const name of Object.keys(credentials)) if (environment[name]) mask(environment[name]);

  const missing = Object.entries(credentials).filter(([name]) => !environment[name]);
  if (missing.length === 0) return [];
  // Hexadecimal digits need no escaping in a URL, a definition or a shell.
  const created = Object.fromEntries(
    missing.map(([name, bytes]) => [name, randomBytes(bytes).toString("hex")]),
  );
  for (const value of Object.values(created)) mask(value);
  await pier.writeEnvironment(stackId, { ...environment, ...created });
  return Object.keys(created);
}
