import { randomBytes } from "node:crypto";

import { APPLICATIONS, INFRASTRUCTURE } from "./inventory.ts";
import type { Pier } from "./pier.ts";
import { Refusal } from "./refusal.ts";
import { applyDefinition, attempt } from "./update-stack.ts";

/** Credentials that their service takes over at its next start. For the others, see docs/infrastructure/security.md. */
const REPLACEABLE = new Set([
  "POSTGRES_MIGRATIONS_PASSWORD",
  "POSTGRES_API_PASSWORD",
  "POSTGRES_BACKUP_PASSWORD",
  "POSTGRES_CMS_PASSWORD",
  "VALKEY_PASSWORD",
  "GAME_SERVER_CREDENTIAL",
  "GATEWAY_KEY",
  "CMS_SECRET",
  "STORAGE_BACKUP_PASSWORD",
  "STORAGE_RESTORE_PASSWORD",
  "STORAGE_CMS_PASSWORD",
  "ERRORS_SESSION_SECRET",
  "ERRORS_API_TOKEN",
]);

interface RotateOptions {
  readonly pier: Pier;
  readonly credential: string;
  readonly mask: (value: string) => void;
}

/**
 * Replaces one credential in the stack that owns it, and then in every stack that has a copy. Returns the names of the stacks.
 * After a failure, another rotation repairs all of them.
 */
export async function rotate({ pier, credential, mask }: RotateOptions): Promise<string[]> {
  if (!REPLACEABLE.has(credential)) {
    throw new Refusal(`${credential} cannot be rotated. Use ${[...REPLACEABLE].join(", ")}`);
  }
  const owner = INFRASTRUCTURE.find(({ credentials }) => credential in credentials);
  const bytes = owner?.credentials[credential];
  if (owner === undefined || bytes === undefined) throw new Error(`Nothing owns ${credential}`);

  const value = randomBytes(bytes).toString("hex");
  mask(value);
  const borrowers = Object.values(APPLICATIONS)
    .flat()
    .filter(({ borrowed = {} }) => borrowed[owner.name]?.includes(credential));
  const changed: string[] = [];
  for (const { name } of [owner, ...borrowers]) {
    /* oxlint-disable eslint/no-await-in-loop -- the owner has to know the new value first */
    const stack = await pier.findStack(name);
    if (stack === undefined) continue;
    const environment = await pier.readEnvironment(stack.id);
    await pier.writeEnvironment(stack.id, { ...environment, [credential]: value });
    // The same definition again, so that Compose replaces the containers that have the credential.
    const failure = await attempt(() => applyDefinition(pier, stack.id, stack.yaml));
    /* oxlint-enable eslint/no-await-in-loop */
    if (failure !== undefined) throw new Error(`${name}: ${failure}. Rotate it again`);
    changed.push(name);
  }
  return changed;
}
