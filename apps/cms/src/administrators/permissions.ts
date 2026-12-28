import {
  type Permission,
  PERMISSIONS,
  permissionSchema,
  TOKEN_PERMISSIONS,
} from "@knit-arcade/contracts";
import { type Access, type FieldAccess, Forbidden, type PayloadRequest } from "payload";
import { z } from "zod";

import type { Actor } from "../platform/proof.ts";

export const roleSchema = z.object({
  protected: z.boolean().nullish(),
  permissions: z.array(permissionSchema).nullish(),
});

/** The token of a program, which its sign-in adds to the account of the administrator. */
export const accessTokenSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  permissions: z.array(permissionSchema),
  expiresAt: z.iso.datetime(),
});
type AccessToken = z.infer<typeof accessTokenSchema>;

const activeSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  state: z.literal("active"),
  roles: z.array(roleSchema).nullish(),
  accessToken: accessTokenSchema.optional(),
});

/**
 * The person and what they may do at this moment, from the account with its roles. Nobody but an active administrator
 * may do anything, so an old sign-in is worth nothing after a deactivation. A token only ever takes permissions away.
 */
// [impl:cms-cli/fr-002#1]
export function readActor(user: unknown): Actor | undefined {
  const parsed = activeSchema.safeParse(user);
  if (!parsed.success) return undefined;
  const { id, name, roles, accessToken } = parsed.data;
  const granted = new Set((roles ?? []).flatMap(permissionsOf));
  const permissions = PERMISSIONS.filter(
    (permission) =>
      granted.has(permission) && (accessToken === undefined || allows(accessToken, permission)),
  );
  return { id, name, permissions };
}

const tokenPermissions: ReadonlySet<Permission> = new Set(TOKEN_PERMISSIONS);

/** Whatever is stored, a token never gets a permission that nobody can choose for one. */
const allows = ({ permissions }: AccessToken, permission: Permission): boolean =>
  tokenPermissions.has(permission) && permissions.includes(permission);

/** The token that a request was sent with, or nothing if a person signed in. */
export function accessTokenOf(user: unknown): AccessToken | undefined {
  return z.object({ accessToken: accessTokenSchema }).safeParse(user).data?.accessToken;
}

/** Owner always has everything, also a permission that did not exist when the role was created. */
export function permissionsOf(role: z.infer<typeof roleSchema>): readonly Permission[] {
  return role.protected === true ? PERMISSIONS : (role.permissions ?? []);
}

// [impl:content-management/fr-004#1]
/** The access control of everything that needs a permission. With several, each of them is enough. */
export function requires(
  ...permissions: readonly [Permission, ...Permission[]]
): (args: { readonly req: PayloadRequest }) => boolean {
  return ({ req }) => {
    const granted = readActor(req.user)?.permissions ?? [];
    return permissions.some((permission) => granted.includes(permission));
  };
}

/** The access control of documents and drafts, which every signed-in administrator may read. */
export const signedIn: Access = ({ req }) => readActor(req.user) !== undefined;

/**
 * Everybody sees what belongs to them, by the field that names its administrator, and only those who manage administrators
 * the rest. A token sees nothing of it.
 */
export function ownOnly(field: "id" | "administrator"): Access {
  const managesAdministrators = requires("administrators.manage");
  return ({ req }) => {
    const actor = readActor(req.user);
    if (actor === undefined || accessTokenOf(req.user) !== undefined) return false;
    return managesAdministrators({ req }) || { [field]: { equals: actor.id } };
  };
}

/** For what only the CMS itself does. */
export const nobody: Access = () => false;

/** For a field that only the CMS itself fills. */
export const noForm: FieldAccess = () => false;

/** The person of a request, or an answer that refuses it. */
export function actorOf(req: PayloadRequest): Actor {
  const actor = readActor(req.user);
  if (actor === undefined) throw new Forbidden(req.t);
  return actor;
}
