import { pbkdf2 } from "node:crypto";
import { promisify } from "node:util";

import {
  type Access,
  APIError,
  type CollectionBeforeOperationHook,
  type CollectionConfig,
  type PayloadRequest,
} from "payload";
import { z } from "zod";

import { nobody, readActor, requires } from "./permissions.ts";

/** What Payload uses to check a password. */
export const PASSWORD_ITERATIONS = 600_000;

const MINUTE_MS = 60_000;
const HOUR_SECONDS = 60 * 60;
/** Every refused sign-in has this text, so that it tells nothing about the account. */
const REFUSAL = "The email address or the password is wrong";

const credentialsSchema = z.object({ email: z.string(), password: z.string() });

const managesAdministrators = requires("administrators.manage");

/** Everybody sees their own account, and only those who manage administrators the others. */
const readAccounts: Access = (args) => {
  const actor = readActor(args.req.user);
  if (actor === undefined) return false;
  return managesAdministrators(args) || { id: { equals: actor.id } };
};

const refuseUnsafeOperations: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation === "login") await spendTimeOfPassword(req, args.data);
  // Payload can create the first account without a sign-in, and extend a sign-in or replace the token of a link on request.
  const refused =
    (operation === "create" && req.context["createsAdministrator"] === undefined) ||
    operation === "refresh" ||
    operation === "forgotPassword";
  if (refused) throw new APIError("This is not possible", 403, null, true);
};

/** Payload does not look at the password of an unknown or locked account, which would show in the duration. */
async function spendTimeOfPassword(req: PayloadRequest, data: unknown): Promise<void> {
  const credentials = credentialsSchema.safeParse(data);
  if (!credentials.success) return;
  const { email, password } = credentials.data;
  const { docs } = await req.payload.find({
    overrideAccess: true,
    collection: "administrators",
    where: { email: { equals: email.trim().toLowerCase() } },
    showHiddenFields: true,
    limit: 1,
    depth: 0,
  });
  const lockedUntil = z.object({ lockUntil: z.iso.datetime() }).safeParse(docs[0]);
  const isLocked = lockedUntil.success && new Date(lockedUntil.data.lockUntil) > new Date();
  if (docs[0] === undefined || isLocked)
    await promisify(pbkdf2)(password, "0".repeat(64), PASSWORD_ITERATIONS, 32, "sha256");
}

export const administrators: CollectionConfig = {
  slug: "administrators",
  admin: {
    useAsTitle: "name",
    group: "Administration",
    defaultColumns: ["name", "email", "state"],
  },
  versions: false,
  auth: {
    maxLoginAttempts: 5,
    lockTime: 15 * MINUTE_MS,
    tokenExpiration: 8 * HOUR_SECONDS,
    useSessions: true,
    removeTokenFromResponses: true,
    cookies: { sameSite: "Strict", secure: true },
    // The roles come with the account, for the check of permissions in each request.
    depth: 1,
  },
  access: {
    admin: ({ req }) => readActor(req.user) !== undefined,
    read: readAccounts,
    // Invitations and changes need rules of their own about owners and rights, so nothing is open until these exist.
    create: nobody,
    update: nobody,
    delete: nobody,
    unlock: nobody,
  },
  endpoints: [
    {
      // Payload registers the first account at this path without asking who sends the request.
      path: "/first-register",
      method: "post",
      handler: () =>
        Response.json({ errors: [{ message: "This is not possible" }] }, { status: 403 }),
    },
  ],
  hooks: {
    beforeOperation: [refuseUnsafeOperations],
    beforeLogin: [
      ({ user }) => {
        if (user["state"] !== "active") throw new APIError(REFUSAL, 401, null, true);
      },
    ],
    afterError: [
      ({ req, error }) => {
        const isRefusal = "status" in error && Number(error.status) < 500;
        if (!isRefusal || !req.pathname.endsWith("/login")) return undefined;
        return { status: 401, response: { errors: [{ message: REFUSAL }] } };
      },
    ],
  },
  fields: [
    { name: "name", type: "text", required: true, minLength: 1, maxLength: 80 },
    {
      name: "state",
      type: "select",
      options: ["invited", "active", "deactivated"],
      required: true,
      defaultValue: "invited",
    },
    { name: "roles", type: "relationship", relationTo: "roles", hasMany: true },
  ],
};
