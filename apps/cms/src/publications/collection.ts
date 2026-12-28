import { DEFINITION_KINDS } from "@knit-arcade/contracts";
import type { CollectionConfig } from "payload";

import { nobody, signedIn } from "../administrators/permissions.ts";

/** The queue of everything that is sent to the platform, and at the same time the history that a document shows. */
export const publications: CollectionConfig = {
  slug: "publications",
  admin: {
    group: "Administration",
    defaultColumns: ["kind", "documentId", "version", "operation", "state", "dueAt"],
  },
  versions: false,
  lockDocuments: false,
  access: { read: signedIn, create: nobody, update: nobody, delete: nobody },
  indexes: [{ fields: ["state", "nextAttemptAt"] }, { fields: ["kind", "documentId", "version"] }],
  fields: [
    { name: "kind", type: "select", options: Object.keys(DEFINITION_KINDS), required: true },
    { name: "documentId", type: "text", required: true },
    { name: "version", type: "number", required: true },
    { name: "operation", type: "select", options: ["publish", "withdraw"], required: true },
    // What is sent, fixed from the start. Empty for a withdrawal.
    { name: "document", type: "json" },
    {
      name: "state",
      type: "select",
      options: [
        "scheduled",
        "waiting",
        "sending",
        "accepted",
        "refused",
        "outdated",
        "failed",
        "cancelled",
      ],
      required: true,
    },
    { name: "dueAt", type: "date", required: true },
    // Only a scheduled one is given up when the platform stays silent.
    { name: "isScheduled", type: "checkbox", required: true, defaultValue: false },
    { name: "administrator", type: "relationship", relationTo: "administrators", required: true },
    // Empty if a person asked for it.
    { name: "accessToken", type: "relationship", relationTo: "access-tokens" },
    // 0 until it was sent for the first time. After that, it may be in force although nobody answered.
    { name: "attempts", type: "number", required: true, defaultValue: 0 },
    { name: "nextAttemptAt", type: "date", required: true },
    // When to ask next whether a failed one is in force after all. Empty once this is known.
    { name: "verifyAt", type: "date" },
    { name: "reasons", type: "json" },
    // The version in force that the platform named in a conflict.
    { name: "currentVersion", type: "number" },
    { name: "answeredAt", type: "date" },
  ],
};
