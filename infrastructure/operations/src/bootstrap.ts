import { ensureCredentials } from "./credentials.ts";
import { ensureDomains } from "./domains.ts";
import { INFRASTRUCTURE, readDefinition } from "./inventory.ts";
import type { Pier } from "./pier.ts";
import { requirePrerequisites, type Resolve } from "./preflight.ts";
import { createStack, updateStack } from "./update-stack.ts";

interface BootstrapOptions {
  readonly pier: Pier;
  readonly resolve: Resolve;
  readonly mask: (value: string) => void;
  readonly report: (line: string) => void;
}

/** Provides every service that the applications need. Repeating it changes nothing that is current. */
// [impl:production-infrastructure/fr-003#1]
export async function bootstrap({ pier, resolve, mask, report }: BootstrapOptions): Promise<void> {
  await requirePrerequisites(pier, resolve);
  const placeholder = await readDefinition("placeholder.yaml");
  for (const { name, file, credentials, route } of INFRASTRUCTURE) {
    // Each stack may need the one before it.
    /* oxlint-disable eslint/no-await-in-loop */
    const id = (await pier.findStack(name))?.id ?? (await createStack(pier, name, placeholder));
    const created = await ensureCredentials(pier, id, { credentials, mask });
    for (const credential of created) report(`${name}: created the credential ${credential}`);

    const update = await updateStack(pier, name, await readDefinition(file));
    if ("reason" in update) throw new Error(`${name}: ${update.reason}`);
    if (route !== undefined) await ensureDomains(pier, id, route);
    /* oxlint-enable eslint/no-await-in-loop */
    report(`${name}: ${update.status}`);
  }
}
