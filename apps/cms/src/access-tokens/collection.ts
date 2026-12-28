import { TOKEN_PERMISSIONS } from "@knit-arcade/contracts";
import type { CollectionConfig } from "payload";

import { noForm, nobody, ownOnly } from "../administrators/permissions.ts";
import { createTokenEndpoints } from "./endpoints.ts";

/** What programs sign in with. Only the endpoints create and revoke one, and nothing else about it ever changes. */
export function createAccessTokens(clock: () => Date): CollectionConfig {
  return {
    slug: "access-tokens",
    // They have a page of their own, because the forms of Payload could not do anything with them.
    admin: { useAsTitle: "name", hidden: true },
    versions: false,
    lockDocuments: false,
    disableDuplicate: true,
    access: { read: ownOnly("administrator"), create: nobody, update: nobody, delete: nobody },
    endpoints: createTokenEndpoints(clock),
    fields: [
      { name: "name", type: "text", required: true },
      { name: "administrator", type: "relationship", relationTo: "administrators", required: true },
      {
        name: "permissions",
        type: "select",
        hasMany: true,
        options: [...TOKEN_PERMISSIONS],
        required: true,
      },
      {
        // The value itself is not stored. It is random, so a fast hash is enough.
        name: "hash",
        type: "text",
        required: true,
        unique: true,
        hidden: true,
        access: { read: noForm },
      },
      { name: "expiresAt", type: "date", required: true },
      { name: "lastUsedAt", type: "date" },
      { name: "revokedAt", type: "date" },
    ],
  };
}
