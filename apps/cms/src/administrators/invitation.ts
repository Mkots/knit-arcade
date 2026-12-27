import { randomBytes } from "node:crypto";

import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeOperationHook,
  type CollectionBeforeValidateHook,
  type Endpoint,
  Forbidden,
  type PayloadRequest,
} from "payload";
import { z } from "zod";

import { type CmsAuditAction, writeAuditEntry } from "../audit/collection.ts";
import { inTransaction } from "../transaction.ts";
import { actUnderLock, describeAccount, ISSUES_LINK, lockAdministration } from "./owners.ts";
import { actorOf } from "./permissions.ts";
import { CREATES_ADMINISTRATOR, USES_LINK } from "./sign-in.ts";

const ACTION = "administratorAction";
const MIN_PASSWORD_LENGTH = 12;

const personSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  email: z.email().max(254),
  roles: z.array(z.uuid()).max(100),
});
type Person = z.infer<typeof personSchema>;

const accountSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  state: z.enum(["invited", "active", "deactivated"]),
});

/** The requests with which administrators are managed. Each one takes its turn, and the rules about rights apply to all. */
// [impl:content-management/fr-003#1]
export function createInvitationEndpoints(origin: string): Endpoint[] {
  return [
    createEndpoint("/invite", async (req) => {
      const person = personSchema.safeParse(await req.json?.());
      if (!person.success)
        throw new APIError("A name, an email address and roles are needed", 400, null, true);
      return invite(req, origin, person.data);
    }),
    createEndpoint("/:id/link", async (req) => {
      const { id, email, state } = await readTarget(req);
      if (state === "deactivated")
        throw new APIError("Reactivate this administrator first", 409, null, true);
      return { id, link: await issueLink(req, origin, email) };
    }),
    createEndpoint("/:id/deactivate", async (req) => {
      const { id } = await readTarget(req);
      // Neither an open sign-in nor a link works from now on.
      return changeState(req, id, "administrator.deactivate", {
        state: "deactivated",
        sessions: [],
        resetPasswordToken: null,
        resetPasswordExpiration: null,
      });
    }),
    createEndpoint("/:id/reactivate", async (req) => {
      const { id, state } = await readTarget(req);
      if (state !== "deactivated")
        throw new APIError("This administrator is not deactivated", 409, null, true);
      // Somebody who never set a password still needs a link.
      const hasPassword = await hasActed(req, id);
      return changeState(req, id, "administrator.reactivate", {
        state: hasPassword ? "active" : "invited",
      });
    }),
  ];
}

function createEndpoint(path: string, work: (req: PayloadRequest) => Promise<object>): Endpoint {
  return {
    path,
    method: "post",
    handler: async (req) => {
      const answer = await inTransaction(req, async () => {
        const { permissions } = await actUnderLock(req);
        if (!permissions.includes("administrators.manage")) throw new Forbidden(req.t);
        return work(req);
      });
      return Response.json(answer, { headers: { "cache-control": "no-store" } });
    },
  };
}

/** Creates an account that nobody can use before its link was opened. */
export async function invite(req: PayloadRequest, origin: string, { name, email, roles }: Person) {
  const created = await withContext(req, { [CREATES_ADMINISTRATOR]: true }, async () =>
    req.payload.create({
      overrideAccess: true,
      collection: "administrators",
      // Payload demands a password. Nobody ever learns this one.
      data: { name, email, roles, state: "invited", password: randomBytes(32).toString("hex") },
      depth: 0,
      req,
    }),
  );
  const { id } = accountSchema.parse(created);
  return { id, link: await issueLink(req, origin, email) };
}

/** A new link replaces the one before. It is part of this answer and of nothing else. */
async function issueLink(req: PayloadRequest, origin: string, email: string): Promise<string> {
  const token = await withContext(
    req,
    { [ISSUES_LINK]: true, [ACTION]: "administrator.link" },
    async () =>
      req.payload.forgotPassword({
        collection: "administrators",
        data: { email },
        disableEmail: true,
        req,
      }),
  );
  return `${origin}/admin/reset/${z.string().min(1).parse(token)}`;
}

async function changeState(
  req: PayloadRequest,
  id: string,
  action: CmsAuditAction,
  data: Readonly<Record<string, unknown>> & { readonly state: string },
) {
  await withContext(req, { [ACTION]: action }, async () =>
    req.payload.update({
      overrideAccess: true,
      collection: "administrators",
      id,
      data: { ...data },
      depth: 0,
      req,
    }),
  );
  return { id, state: data.state };
}

/** The hooks get to know with this what an operation of Payload is for. */
async function withContext<Result>(
  req: PayloadRequest,
  marks: Readonly<Record<string, unknown>>,
  work: () => Promise<Result>,
): Promise<Result> {
  Object.assign(req.context, marks);
  try {
    return await work();
  } finally {
    for (const mark of Object.keys(marks)) delete req.context[mark];
  }
}

async function readTarget(req: PayloadRequest): Promise<z.infer<typeof accountSchema>> {
  const id = z.uuid().safeParse(req.routeParams?.["id"]);
  if (!id.success) throw new APIError("Wrong request", 400, null, true);
  return accountSchema.parse(
    await req.payload.findByID({
      overrideAccess: true,
      collection: "administrators",
      id: id.data,
      depth: 0,
      req,
    }),
  );
}

/** Two uses of one link wait for each other, and the second one finds it used. */
export const usePasswordLink: CollectionBeforeOperationHook = async ({ operation, req }) => {
  if (operation !== "resetPassword") return;
  await lockAdministration(req);
  req.context[USES_LINK] = true;
};

/** Payload stores exactly this object after it checked the link and the password. */
export const activateWithPassword: CollectionBeforeValidateHook = ({ data, req }) => {
  if (req.context[USES_LINK] === true)
    Object.assign(data ?? {}, { state: "active", resetPasswordToken: null });
  return data;
};

/** Undefined is no change. Only a link brings a password, and Payload checks it with this. */
export function checkPassword(value: unknown): true | string {
  if (value === undefined || value === null) return true;
  const isLongEnough = typeof value === "string" && Array.from(value).length >= MIN_PASSWORD_LENGTH;
  return isLongEnough || `A password has at least ${MIN_PASSWORD_LENGTH} characters`;
}

/** Their name has to stay in the audit. */
export function refuseDeletion(clock: () => Date): CollectionBeforeDeleteHook {
  return async ({ id, req }) => {
    const stored = await req.payload.findByID({
      overrideAccess: true,
      collection: "administrators",
      id,
      depth: 0,
      req,
    });
    const { state } = accountSchema.parse(stored);
    if (state !== "invited" || (await hasActed(req, String(id))))
      throw new APIError(
        "Only an invitation that nobody used can be deleted. Deactivate this administrator instead",
        409,
        null,
        true,
      );
    await writeAuditEntry(
      { payload: req.payload, req },
      {
        at: clock(),
        administrator: actorOf(req),
        action: "administrator.delete",
        targetType: "administrator",
        targetId: String(id),
        result: "done",
      },
    );
  };
}

async function hasActed(req: PayloadRequest, id: string): Promise<boolean> {
  const { totalDocs } = await req.payload.count({
    overrideAccess: true,
    collection: "audit-entries",
    where: { administrator: { equals: id } },
    req,
  });
  return totalDocs > 0;
}

export function auditAdministrator(clock: () => Date): CollectionAfterChangeHook {
  return async ({ doc, operation, req }) => {
    const { id } = z.object({ id: z.uuid() }).parse(doc);
    const marked = z.custom<CmsAuditAction>((value) => typeof value === "string");
    const action = marked.safeParse(req.context[ACTION]).data;
    await writeAuditEntry(
      { payload: req.payload, req },
      {
        at: clock(),
        // The operator of the server has no account.
        administrator: req.user === null ? null : actorOf(req),
        action:
          action ?? (operation === "create" ? "administrator.create" : "administrator.change"),
        targetType: "administrator",
        targetId: id,
        result: "done",
        details: await describeAccount(req, doc),
      },
    );
  };
}
