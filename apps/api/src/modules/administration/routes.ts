import {
  DEFINITION_KINDS,
  type DefinitionKindName,
  definitionVersionSchema,
  isDefinitionKind,
  MAX_PUBLICATION_BYTES,
  type Permission,
  previewRequestSchema,
  type ProofClaims,
  publicationRequestSchema,
  type Reason,
} from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import type { Logger } from "pino";
import { z } from "zod";

import { failure } from "../../failure.ts";
import { type Actor, writeAuditEntry } from "./audit.ts";
import {
  createPreview,
  type DefinitionKind,
  type Publication,
  publishDefinition,
  readDefinitions,
} from "./definitions.ts";
import { checkProof, isProofOf, type ProofKeys } from "./proof.ts";

export interface AdministrationOptions {
  readonly database: Database;
  readonly logger: Logger;
  readonly clock: () => Date;
  readonly proofKeys: ProofKeys;
  /** The kinds of all modules. */
  readonly kinds: readonly DefinitionKind[];
}

interface AdministrationEnvironment {
  Variables: { requestId: string; claims: ProofClaims };
}
type RequestContext = Context<AdministrationEnvironment>;

const idSchema = z.uuid().transform((id) => id.toLowerCase());
const versionSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(definitionVersionSchema);
const pageSchema = z.object({ id: idSchema.optional(), after: idSchema.optional() });

/** The paths below `/internal/v1` for the CMS. Nothing is read or changed before the proof was checked. */
export function createAdministrationRoutes(
  options: AdministrationOptions,
): Hono<AdministrationEnvironment> {
  const routes = new Hono<AdministrationEnvironment>();
  for (const path of ["/definitions/*", "/content/*", "/admin/*"]) {
    routes.use(path, ...requireProof(options));
  }
  for (const path of ["definitions", "content"] as const) {
    addDefinitionRoutes(routes, path, options);
  }
  return routes;
}

function addDefinitionRoutes(
  routes: Hono<AdministrationEnvironment>,
  path: "definitions" | "content",
  options: AdministrationOptions,
): void {
  const kinds = new Map(options.kinds.map((kind) => [kind.kind, kind]));
  const findKind = (name: string) =>
    isDefinitionKind(name) && DEFINITION_KINDS[name].path === path ? name : undefined;

  routes.put(`/${path}/:kind/:id/versions/:version`, async (context) => {
    const name = findKind(context.req.param("kind"));
    if (name === undefined) return refuseRequest(context, "This kind does not exist here");
    const id = idSchema.safeParse(context.req.param("id"));
    const { publish } = DEFINITION_KINDS[name];
    if (!hasPermission(context, publish)) {
      await recordForbidden(options, context, { type: name, id: id.data ?? null });
      return refusePermission(context, publish);
    }
    const kind = kinds.get(name);
    const version = versionSchema.safeParse(context.req.param("version"));
    const body = await readBody(context, publicationRequestSchema);
    if (kind === undefined || !id.success || !version.success || body === undefined) {
      return refuseRequest(context, "The path or the form of the request is wrong");
    }
    return answerPublication(context, options, {
      kind,
      id: id.data,
      version: version.data,
      document: body.document,
      actor: readActor(context),
    });
  });

  routes.get(`/${path}/:kind`, async (context) => {
    const name = findKind(context.req.param("kind"));
    if (name === undefined) return refuseRequest(context, "This kind does not exist here");
    const { publish, edit } = DEFINITION_KINDS[name];
    if (!hasPermission(context, edit) && !hasPermission(context, publish)) {
      return refusePermission(context, edit);
    }
    const page = pageSchema.safeParse(context.req.query());
    if (!page.success) return refuseRequest(context, "`id` and `after` must be identifiers");
    return context.json(await readDefinitions(options.database, name, page.data));
  });

  routes.post(`/${path}/:kind/:id/previews`, async (context) => {
    if (!hasPermission(context, "content.edit")) return refusePermission(context, "content.edit");
    const name = findKind(context.req.param("kind"));
    const kind = name === undefined ? undefined : kinds.get(name);
    if (kind?.createPreview === undefined) {
      const message = "This kind has no preview";
      return context.json(failure("not_found", message, context.get("requestId")), 404);
    }
    const id = idSchema.safeParse(context.req.param("id"));
    const body = await readBody(context, previewRequestSchema);
    if (!id.success || body === undefined) {
      return refuseRequest(context, "The path or the form of the request is wrong");
    }
    const actor = readActor(context);
    const preview = await createPreview(options, { kind, id: id.data, actor, ...body });
    if (preview.status !== "created") {
      return refuseDocument(context, preview.status === "refused" ? preview.reasons : []);
    }
    return context.json({ url: preview.url, expiresAt: preview.expiresAt.toISOString() }, 201);
  });
}

async function answerPublication(
  context: RequestContext,
  options: AdministrationOptions,
  publication: Publication,
): Promise<Response> {
  const result = await publishDefinition(options, publication);
  const requestId = context.get("requestId");
  switch (result.status) {
    case "accepted": {
      if (result.isRepeated) context.header("Idempotent-Replay", "true");
      const { kind, id, version } = publication;
      const acceptedAt = result.acceptedAt.toISOString();
      return context.json({ status: "accepted", kind: kind.kind, id, version, acceptedAt });
    }
    case "outdated": {
      const { currentVersion } = result;
      const message = "A newer version is in force";
      return context.json(failure("version_outdated", message, requestId, { currentVersion }), 409);
    }
    case "conflict": {
      const { currentVersion } = result;
      options.logger.error(
        { requestId, kind: publication.kind.kind, id: publication.id, currentVersion },
        "a version arrived with other content",
      );
      const message = "This version is in force with other content";
      return context.json(
        failure("idempotency_conflict", message, requestId, { currentVersion }),
        409,
      );
    }
    case "refused":
      return refuseDocument(context, result.reasons);
  }
}

/** The signature first, then the size, and then the hash over the whole request. */
function requireProof({ logger, clock, proofKeys }: AdministrationOptions) {
  const refuse = (context: RequestContext, cause: string) => {
    const requestId = context.get("requestId");
    logger.error({ requestId, cause }, "a proof was refused");
    return context.json(failure("invalid_proof", "A valid proof is missing", requestId), 401);
  };
  return [
    createMiddleware<AdministrationEnvironment>(async (context, next) => {
      const now = clock();
      const proof = checkProof(context.req.header("authorization"), { keys: proofKeys, now });
      if (proof.status === "invalid") {
        closeUnread(context);
        return refuse(context, proof.cause);
      }
      context.set("claims", proof.claims);
      return next();
    }),
    bodyLimit({
      maxSize: MAX_PUBLICATION_BYTES,
      onError: (context: RequestContext) => {
        closeUnread(context);
        return refuseRequest(context, "The request is too large");
      },
    }),
    createMiddleware<AdministrationEnvironment>(async (context, next) => {
      const { pathname, search } = new URL(context.req.url);
      const isRight = isProofOf(context.get("claims"), {
        method: context.req.method,
        path: `${pathname}${search}`,
        idempotencyKey: context.req.header("idempotency-key") ?? "",
        body: new Uint8Array(await context.req.arrayBuffer()),
      });
      return isRight ? next() : refuse(context, "for another request");
    }),
  ] as const;
}

/** The rest of the request is never read, so the caller must not send another one on this connection. */
function closeUnread(context: RequestContext): void {
  context.header("connection", "close");
}

function hasPermission(context: RequestContext, permission: Permission): boolean {
  return context.get("claims").permissions.includes(permission);
}

function readActor(context: RequestContext): Actor {
  const { sub, name } = context.get("claims");
  return { administratorId: sub, name };
}

async function readBody<Schema extends z.ZodType>(
  context: RequestContext,
  schema: Schema,
): Promise<z.output<Schema> | undefined> {
  const text = await context.req.text();
  // PostgreSQL cannot store this character. An escaped backslash before it makes it a normal text.
  if (text.replaceAll(String.raw`\\`, "").includes(String.raw`\u0000`)) return undefined;
  const parsed = z
    .string()
    .transform((value, issues) => {
      try {
        const json: unknown = JSON.parse(value);
        return json;
      } catch {
        issues.addIssue({ code: "custom", message: "Must be JSON" });
        return z.NEVER;
      }
    })
    .pipe(schema)
    .safeParse(text);
  return parsed.data;
}

async function recordForbidden(
  { database, clock }: AdministrationOptions,
  context: RequestContext,
  target: { readonly type: DefinitionKindName; readonly id: string | null },
): Promise<void> {
  const body = await readBody(context, publicationRequestSchema);
  await database.transaction().execute((tx) =>
    writeAuditEntry(tx, {
      at: clock(),
      actor: readActor(context),
      action: body?.document === null ? "definition.withdraw" : "definition.publish",
      target,
      result: "forbidden",
      details: {},
    }),
  );
}

function refuseRequest(context: RequestContext, message: string): Response {
  return context.json(failure("invalid_request", message, context.get("requestId")), 400);
}

function refusePermission(context: RequestContext, permission: Permission): Response {
  const message = "The administrator lacks a permission";
  const details = { permission };
  return context.json(failure("forbidden", message, context.get("requestId"), details), 403);
}

function refuseDocument(context: RequestContext, reasons: readonly Reason[]): Response {
  const rules = reasons.length === 1 ? "1 rule" : `${reasons.length} rules`;
  const message = `The document breaks ${rules}`;
  const details = { reasons };
  return context.json(
    failure("definition_refused", message, context.get("requestId"), details),
    422,
  );
}
