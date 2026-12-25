import { ensureCredentials } from "./credentials.ts";
import { INFRASTRUCTURE, readDefinition } from "./inventory.ts";
import type { Pier } from "./pier.ts";
import { createStack, updateStack } from "./update-stack.ts";

interface BootstrapOptions {
  readonly pier: Pier;
  readonly mask: (value: string) => void;
  readonly report: (line: string) => void;
}

/** Provides every service that the applications need. Repeating it changes nothing that is current. */
// [impl:production-infrastructure/fr-003#1]
export async function bootstrap({ pier, mask, report }: BootstrapOptions): Promise<void> {
  const placeholder = await readDefinition("placeholder.yaml");
  for (const { name, file, credentials } of INFRASTRUCTURE) {
    // Each stack may need the one before it.
    /* oxlint-disable eslint/no-await-in-loop */
    const id = (await pier.findStack(name))?.id ?? (await createStack(pier, name, placeholder));
    const created = await ensureCredentials(pier, id, { names: credentials, mask });
    for (const credential of created) report(`${name}: created the credential ${credential}`);

    const update = await updateStack(pier, name, await readDefinition(file));
    /* oxlint-enable eslint/no-await-in-loop */
    if ("reason" in update) throw new Error(`${name}: ${update.reason}`);
    report(`${name}: ${update.status}`);
  }
}
