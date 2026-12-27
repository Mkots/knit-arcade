import { z } from "zod";

/** Every permission that exists. An action needs exactly one of them. */
export const PERMISSIONS = [
  "content.edit",
  "content.publish",
  "catalog.edit",
  "catalog.publish",
  "rewards.edit",
  "rewards.publish",
  "tournaments.edit",
  "tournaments.publish",
  "tournaments.cancel",
  "switches.change",
  "players.read",
  "players.email",
  "players.block",
  "wallets.read",
  "wallets.adjust",
  "sessions.read",
  "audit.read",
  "administrators.manage",
  "roles.manage",
] as const;

export const permissionSchema = z.enum(PERMISSIONS);
export type Permission = z.infer<typeof permissionSchema>;

const EDITING = ["content.edit", "catalog.edit", "rewards.edit", "tournaments.edit"] as const;
const READING = ["players.read", "wallets.read", "sessions.read"] as const;

/** The roles that exist from the start, with the permissions of the specification. */
export const START_ROLES = {
  Owner: PERMISSIONS,
  Editor: [...EDITING, "content.publish"],
  "Game operator": [
    ...EDITING,
    "catalog.publish",
    "rewards.publish",
    "tournaments.publish",
    "tournaments.cancel",
    "switches.change",
    ...READING,
  ],
  Support: [...READING, "players.email", "players.block"],
  Auditor: [...READING, "audit.read"],
} as const satisfies Readonly<Record<string, readonly Permission[]>>;
