import type { Route } from "./inventory.ts";
import { type Pier, PierError } from "./pier.ts";

/** Gives a service its public names. Pier orders the certificates and leads HTTP to HTTPS. A name that leads to something else is never taken over. */
// [impl:production-infrastructure/fr-007#1]
// [impl:production-infrastructure/fr-010#1]
export async function ensureDomains(
  pier: Pier,
  stackId: string,
  { service, names }: Route,
): Promise<void> {
  const domains = await pier.listDomains();
  for (const name of names) {
    const present = domains.find(({ domain }) => domain === name);
    if (present && (present.service_id !== stackId || present.compose_service !== service)) {
      throw new PierError(`The name ${name} already leads to another service`);
    }
    if (present?.is_active) continue;
    /* oxlint-disable eslint/no-await-in-loop -- Pier writes the routes of a stack into one file */
    const id = present?.id ?? (await pier.createDomain(name, stackId, service));
    await pier.activateDomain(id);
    /* oxlint-enable eslint/no-await-in-loop */
  }
}
