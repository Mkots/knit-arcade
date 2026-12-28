import { sql } from "@payloadcms/db-postgres";
import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeOperationHook,
  Forbidden,
  type PayloadRequest,
} from "payload";
import { z } from "zod";

import { executeIn } from "../database.ts";
import type { Actor } from "../platform/proof.ts";
import { accessTokenOf, actorOf, permissionsOf, readActor, roleSchema } from "./permissions.ts";

const countSchema = z.tuple([z.object({ count: z.coerce.number() })]);

const referenceSchema = z.union([z.uuid(), z.object({ id: z.uuid() }).transform(({ id }) => id)]);
const accountSchema = z.object({
  state: z.enum(["invited", "active", "deactivated"]),
  roles: z.array(referenceSchema).nullish(),
});
const ownerSchema = z.object({ roles: z.array(roleSchema) });
const storedRolesSchema = z.array(roleSchema.extend({ id: z.uuid(), name: z.string() }));
type StoredRole = z.infer<typeof storedRolesSchema>[number];

interface Account {
  readonly state: z.infer<typeof accountSchema>["state"];
  readonly roles: readonly StoredRole[];
}

/** Marks a request that creates a link. Whoever has it can act as this person. */
export const ISSUES_LINK = "issuesLink";

/** Lets one change of administrators and roles follow the other, so that each one sees the result of those before. */
export async function lockAdministration(req: PayloadRequest): Promise<void> {
  await executeIn(req, sql`select pg_advisory_xact_lock(hashtextextended('cms.owners', 0))`);
}

/** Takes the lock, and reads again who acts, because they may have lost their rights while they waited. */
export async function actUnderLock(req: PayloadRequest): Promise<Actor> {
  const { id } = actorOf(req);
  await lockAdministration(req);
  const account = await req.payload.findByID({
    overrideAccess: true,
    collection: "administrators",
    id,
    depth: 1,
    req,
  });
  if (req.user === null) throw new Forbidden(req.t);
  // The account does not know the token of the request, which has to keep limiting it.
  Object.assign(req.user, account);
  const actor = readActor(req.user);
  if (actor === undefined) throw new Forbidden(req.t);
  return actor;
}

/** Refuses a change of many records at once, and lets every other one wait for its turn. */
export const changeOneByOne: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== "create" && operation !== "update" && operation !== "delete") return;
  if (operation !== "create" && !z.object({ id: z.uuid() }).safeParse(args).success)
    throw new APIError("Change one after the other", 400, null, true);
  // Without a person, it is the CMS itself. The access control refuses everybody else.
  if (readActor(req.user) !== undefined) await actUnderLock(req);
};

/** What applies to each change of an administrator, whichever way it takes. */
export const protectRights: CollectionBeforeChangeHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (req.user === null) return;
  const before = operation === "create" ? undefined : await readAccount(req, originalDoc);
  const after = await readAccount(req, { ...originalDoc, ...data });
  const actor = actorOf(req);

  const known = new Set(before?.roles.map(({ id }) => id));
  const added = after.roles.filter(({ id }) => !known.has(id));
  const isOwnAccount = z.object({ id: z.literal(actor.id) }).safeParse(originalDoc).success;
  if (isOwnAccount && (added.length > 0 || after.roles.length !== known.size))
    throw new APIError("Nobody can change their own roles", 403, null, true);
  refuseForeignPermissions(
    actor,
    (req.context[ISSUES_LINK] === true ? after.roles : added).flatMap(permissionsOf),
  );
  await protectOwners(req, before, after);
};

/** Nobody gives more than they have. */
// [impl:content-management/fr-005#1]
export function refuseForeignPermissions(actor: Actor, given: Actor["permissions"]): void {
  const missing = given.filter((permission) => !actor.permissions.includes(permission));
  if (missing.length === 0) return;
  const names = [...new Set(missing)].join(", ");
  throw new APIError(`You cannot give what you do not have: ${names}`, 403, null, true);
}

/** Only owners decide about owners, and one of them always stays. The lock is held, so the count is still true at the end. */
// [impl:content-management/fr-006#1]
async function protectOwners(
  req: PayloadRequest,
  before: Account | undefined,
  after: Account,
): Promise<void> {
  const concernsOwner = before?.roles.some(isOwner) === true || after.roles.some(isOwner);
  if (!concernsOwner) return;
  const isPerson = accessTokenOf(req.user) === undefined;
  if (!isPerson || !ownerSchema.parse(req.user).roles.some(isOwner))
    throw new APIError("Only an owner may do this with an owner", 403, null, true);

  if (!isActiveOwner(before) || isActiveOwner(after)) return;
  const rows = await executeIn(
    req,
    sql`
      select count(distinct person.id) from cms.administrators person
      join cms.administrators_rels given on given.parent_id = person.id
      join cms.roles role on role.id = given.roles_id
      where person.state = 'active' and role.protected`,
  );
  // The change is not stored yet, so the person counts.
  if (countSchema.parse(rows)[0].count <= 1)
    throw new APIError("The last active owner has to stay", 409, null, true);
}

const isOwner = (role: z.infer<typeof roleSchema>): boolean => role.protected === true;

const isActiveOwner = (account: Account | undefined): boolean =>
  account?.state === "active" && account.roles.some(isOwner);

async function readAccount(req: PayloadRequest, document: unknown): Promise<Account> {
  const account = accountSchema.safeParse(document);
  if (!account.success) throw unknownRole();
  const { state, roles } = account.data;
  return { state, roles: await readRoles(req, roles ?? []) };
}

async function readRoles(req: PayloadRequest, ids: readonly string[]): Promise<StoredRole[]> {
  if (ids.length === 0) return [];
  const { docs } = await req.payload.find({
    overrideAccess: true,
    collection: "roles",
    where: { id: { in: [...ids] } },
    pagination: false,
    depth: 0,
    req,
  });
  const roles = storedRolesSchema.parse(docs);
  if (roles.length < new Set(ids).size) throw unknownRole();
  return roles;
}

const unknownRole = () => new APIError("This role does not exist", 400, null, true);

/** The names of the roles in a stored account, for the audit. */
export async function describeAccount(req: PayloadRequest, document: unknown) {
  const { state, roles } = await readAccount(req, document);
  return { state, roles: roles.map(({ name }) => name) };
}
