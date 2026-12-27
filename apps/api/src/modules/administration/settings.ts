import { SETTINGS_ID, type SettingsDocument, settingsDocumentSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { DefinitionKind } from "./definitions.ts";

/** The global settings. The table of the definitions is their only place, so there is nothing else to store. */
export const settingsKind: DefinitionKind<SettingsDocument> = {
  kind: "settings",
  schema: settingsDocumentSchema,
  withdrawable: false,
  applyDefinition(_tx, { id }) {
    if (id === SETTINGS_ID) return Promise.resolve({ status: "accepted" });
    const message = `The only document of this kind is ${SETTINGS_ID}`;
    return Promise.resolve({
      status: "refused",
      reasons: [{ field: "", code: "not_unique", message }],
    });
  },
};

/** The global settings in force. Everything is empty until the first publication. */
export async function siteSettings(tx: Transaction): Promise<SettingsDocument> {
  const row = await tx
    .selectFrom("platform.definition")
    .select("document")
    .where("kind", "=", "settings")
    .where("id", "=", SETTINGS_ID)
    .executeTakeFirst();
  return settingsDocumentSchema.parse(row?.document ?? {});
}
