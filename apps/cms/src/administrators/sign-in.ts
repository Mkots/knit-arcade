import { pbkdf2 } from "node:crypto";
import { promisify } from "node:util";

import {
  APIError,
  type CollectionAfterErrorHook,
  type CollectionAfterLoginHook,
  type CollectionAfterLogoutHook,
  type CollectionBeforeLoginHook,
  type CollectionBeforeOperationHook,
  type CollectionConfig,
  type PayloadRequest,
} from "payload";
import { z } from "zod";

import { writeAuditEntry } from "../audit/collection.ts";
import { ISSUES_LINK } from "./owners.ts";

/** What Payload uses to check a password. */
export const PASSWORD_ITERATIONS = 600_000;
/** Marks the operations of the CMS itself that create an account. */
export const CREATES_ADMINISTRATOR = "createsAdministrator";
/** Marks a request in which somebody uses their link. */
export const USES_LINK = "usesLink";

const MINUTE_MS = 60_000;
const HOUR_SECONDS = 60 * 60;
/** Every refused sign-in has this text, so that it tells nothing about the account. */
const REFUSAL = "The email address or the password is wrong";
const SIGN_IN_ADDRESS = "signInAddress";

const credentialsSchema = z.object({ email: z.string(), password: z.string() });
const foundSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  state: z.string(),
  lockUntil: z.iso.datetime().nullish(),
});
type Found = z.infer<typeof foundSchema>;

/** Five wrong passwords lock an account for 15 minutes, and nobody stays signed in for more than 8 hours. */
// [impl:content-management/fr-002#1]
export const signInRules: Exclude<CollectionConfig["auth"], boolean | undefined> = {
  maxLoginAttempts: 5,
  lockTime: 15 * MINUTE_MS,
  tokenExpiration: 8 * HOUR_SECONDS,
  useSessions: true,
  removeTokenFromResponses: true,
  forgotPassword: { expiration: 24 * HOUR_SECONDS * 1000 },
  cookies: { sameSite: "Strict", secure: true },
  // The roles come with the account, for the check of permissions in each request.
  depth: 1,
};

/** Payload can create the first account without a sign-in, extend a sign-in, and replace the token of a link on request. */
export const refuseUnsafeOperations: CollectionBeforeOperationHook = async ({
  args,
  operation,
  req,
}) => {
  if (operation === "login") await prepareSignIn(req, args.data);
  const mayCreate = req.context[CREATES_ADMINISTRATOR] === true;
  const hasPassword = z
    .object({ data: z.object({ password: z.string() }) })
    .safeParse(args).success;
  const refused =
    (operation === "create" && !mayCreate) ||
    // Only the person themselves sets it, with a link.
    (operation === "update" && hasPassword) ||
    operation === "refresh" ||
    (operation === "forgotPassword" && req.context[ISSUES_LINK] !== true);
  if (refused) throw new APIError("This is not possible", 403, null, true);
};

/** Payload does not look at the password of an unknown or locked account, which would show in the duration. */
async function prepareSignIn(req: PayloadRequest, data: unknown): Promise<void> {
  const credentials = credentialsSchema.safeParse(data);
  if (!credentials.success) return;
  const { email, password } = credentials.data;
  req.context[SIGN_IN_ADDRESS] = email;
  const account = await findByAddress(req, email);
  if (account === undefined || isLocked(account))
    await promisify(pbkdf2)(password, "0".repeat(64), PASSWORD_ITERATIONS, 32, "sha256");
}

async function findByAddress(
  { payload }: PayloadRequest,
  email: string,
): Promise<Found | undefined> {
  const { docs } = await payload.find({
    overrideAccess: true,
    collection: "administrators",
    where: { email: { equals: email.trim().toLowerCase() } },
    showHiddenFields: true,
    limit: 1,
    depth: 0,
  });
  return z.array(foundSchema).parse(docs)[0];
}

/** Payload looks at the time of the process as well. */
function isLocked({ lockUntil }: Found): boolean {
  return typeof lockUntil === "string" && new Date(lockUntil) > new Date();
}

export const refuseInactive: CollectionBeforeLoginHook = ({ user }) => {
  if (user["state"] !== "active") throw new APIError(REFUSAL, 401, null, true);
};

/** Gives every refused sign-in one answer. Only the audit knows the cause. */
export function hideCause(clock: () => Date): CollectionAfterErrorHook {
  return async ({ req, error }) => {
    const isRefusal = "status" in error && Number(error.status) < 500;
    if (!isRefusal || !req.pathname.endsWith("/login")) return undefined;
    const address = z.string().safeParse(req.context[SIGN_IN_ADDRESS]);
    const account = address.success ? await findByAddress(req, address.data) : undefined;
    // Outside of the transaction of the sign-in, which was undone.
    await writeAuditEntry(
      { payload: req.payload },
      {
        at: clock(),
        administrator: account ?? null,
        action: "sign-in",
        targetType: "administrator",
        targetId: account?.id ?? null,
        result: describeCause(account),
      },
    );
    return { status: 401, response: { errors: [{ message: REFUSAL }] } };
  };
}

function describeCause(account: Found | undefined): string {
  if (account === undefined) return "unknown_address";
  if (account.state !== "active") return "not_active";
  return isLocked(account) ? "locked" : "wrong_password";
}

export function auditSignIn(clock: () => Date): CollectionAfterLoginHook {
  return async ({ req }) => {
    if (req.context[USES_LINK] === true) await auditOwn(req, clock, "administrator.password");
    await auditOwn(req, clock, "sign-in");
  };
}

export function auditSignOut(clock: () => Date): CollectionAfterLogoutHook {
  return async ({ req }) => auditOwn(req, clock, "sign-out");
}

async function auditOwn(
  req: PayloadRequest,
  clock: () => Date,
  action: "administrator.password" | "sign-in" | "sign-out",
): Promise<void> {
  const administrator = z.object({ id: z.uuid(), name: z.string() }).parse(req.user);
  await writeAuditEntry(
    { payload: req.payload, req },
    {
      at: clock(),
      administrator,
      action,
      targetType: "administrator",
      targetId: administrator.id,
      result: "done",
    },
  );
}
