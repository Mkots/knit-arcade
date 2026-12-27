import { createHash } from "node:crypto";

import type { DefinitionKindName, JsonValue, Reason } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import type { Logger } from "pino";
import { z } from "zod";

import { type Actor, writeAuditEntry } from "./audit.ts";
import { parseDocument } from "./reasons.ts";

/** One version of a document, as the module of its kind gets it. */
export interface Definition<Document> {
  readonly kind: DefinitionKindName;
  readonly id: string;
  readonly version: number;
  readonly document: Document;
  /** `null` for a definition that the platform ships with. */
  readonly actor: Actor | null;
}

interface Refused {
  readonly status: "refused";
  readonly reasons: readonly Reason[];
}

/** The answer of a module to a document. */
export type Applied = { readonly status: "accepted" } | Refused;

export type PreviewResult =
  | { readonly status: "created"; readonly url: string; readonly expiresAt: Date }
  | Refused;

/**
 * What a module offers for each of its kinds. Permission, order, repetition and audit are already dealt with. The functions
 * run in the open transaction, never commit it, and never wait for the network.
 */
export interface DefinitionKind<Document = unknown> {
  readonly kind: DefinitionKindName;
  /** Refuses unknown fields. */
  readonly schema: z.ZodType<Document>;
  readonly withdrawable: boolean;
  /** The document is `null` for a withdrawal. */
  applyDefinition(tx: Transaction, definition: Definition<Document | null>): Promise<Applied>;
  createPreview?(tx: Transaction, definition: Definition<Document>): Promise<PreviewResult>;
  /** What exists from the first start. */
  readonly shipped?: readonly { readonly id: string; readonly document: JsonValue }[];
}

interface PermanentKind<Document> {
  readonly kind: DefinitionKindName;
  readonly schema: z.ZodType<Document>;
  readonly apply: (tx: Transaction, definition: Definition<Document>) => Promise<Applied>;
  readonly shipped?: DefinitionKind["shipped"];
}

/** A kind whose documents are never withdrawn, so that its module always gets a document. */
export function createPermanentKind<Document>({
  kind,
  schema,
  apply,
  shipped = [],
}: PermanentKind<Document>): DefinitionKind<Document> {
  return {
    kind,
    schema,
    withdrawable: false,
    applyDefinition: (tx, { document, ...rest }) => {
      if (document === null) throw new Error(`A document of the kind ${kind} was withdrawn`);
      return apply(tx, { ...rest, document });
    },
    shipped,
  };
}

export interface Publication {
  readonly kind: DefinitionKind;
  readonly id: string;
  readonly version: number;
  readonly document: JsonValue;
  /** `null` for a command of an operator, which leaves no entry in the audit of the administrators. */
  readonly actor: Actor | null;
}

type PublicationResult =
  | { readonly status: "accepted"; readonly acceptedAt: Date; readonly isRepeated: boolean }
  | { readonly status: "outdated" | "conflict"; readonly currentVersion: number }
  | Refused;

interface Dependencies {
  readonly database: Database;
  readonly clock: () => Date;
}

/** What others need goes first: level tracks and categories refer to nothing, and games to a category. */
const SHIPPED_FIRST: readonly DefinitionKindName[] = [
  "item",
  "level-track",
  "game-category",
  "game",
];

/** Brings a version into force, or says why not. Two versions of one document wait for each other. */
// [impl:content-management/fr-010#1]
export async function publishDefinition(
  { database, clock }: Dependencies,
  publication: Publication,
): Promise<PublicationResult> {
  const { kind, id, version, document, actor } = publication;
  return database.transaction().execute(async (tx) => {
    const inForce = await lockDefinition(tx, kind.kind, id);
    const at = clock();
    const hash = hashContent(document);
    const record = async (result: string, details: Readonly<Record<string, JsonValue>>) => {
      if (actor === null) return;
      await writeAuditEntry(tx, {
        at,
        actor,
        action: document === null ? "definition.withdraw" : "definition.publish",
        target: { type: kind.kind, id },
        result,
        details: { version, ...details },
      });
    };

    if (inForce !== undefined && version <= inForce.version) {
      const currentVersion = inForce.version;
      if (version === currentVersion && hash.equals(inForce.content_hash)) {
        return { status: "accepted", acceptedAt: inForce.accepted_at, isRepeated: true };
      }
      const isOutdated = version < currentVersion;
      await record(isOutdated ? "version_outdated" : "idempotency_conflict", { currentVersion });
      return { status: isOutdated ? "outdated" : "conflict", currentVersion };
    }

    const applied = await applyDocument(tx, publication);
    if (applied.status === "refused") {
      const reasons = applied.reasons.map(({ field, code }) => ({ field, code }));
      await record("definition_refused", { reasons });
      return applied;
    }
    await storeDefinition(tx, publication, { at, hash });
    await record("done", {});
    return { status: "accepted", acceptedAt: at, isRepeated: false };
  });
}

/** Asks the module of the kind for a page that shows a draft. What is in force does not change. */
export async function createPreview(
  { database, clock }: Dependencies,
  { kind, id, version, document, actor }: Publication & { readonly actor: Actor },
): Promise<PreviewResult | { readonly status: "not_possible" }> {
  return database.transaction().execute(async (tx) => {
    const preview = await showDraft(tx, { kind, id, version, document, actor });
    if (preview.status === "not_possible") return preview;
    await writeAuditEntry(tx, {
      at: clock(),
      actor,
      action: "preview.create",
      target: { type: kind.kind, id },
      result: preview.status === "created" ? "done" : "definition_refused",
      details: { version },
    });
    return preview;
  });
}

async function showDraft(
  tx: Transaction,
  { kind, document, ...rest }: Publication,
): Promise<PreviewResult | { readonly status: "not_possible" }> {
  const createPage = kind.createPreview?.bind(kind);
  if (createPage === undefined) return { status: "not_possible" };
  const parsed = parseDocument(kind.schema, document);
  if (parsed.status === "refused") return parsed;
  const definition = { kind: kind.kind, document: parsed.document, ...rest };
  return undoIfRefused(tx, () => createPage(tx, definition));
}

/** Applies every definition that the platform ships with and that is missing. One that exists is never touched. */
export async function applyShippedDefinitions(
  { database, clock, logger }: Dependencies & { readonly logger: Logger },
  kinds: readonly DefinitionKind[],
): Promise<void> {
  const place = ({ kind }: DefinitionKind) => {
    const index = SHIPPED_FIRST.indexOf(kind);
    return index === -1 ? SHIPPED_FIRST.length : index;
  };
  const inOrder = kinds.toSorted((one, other) => place(one) - place(other));
  const shipped = inOrder.flatMap((kind) =>
    (kind.shipped ?? []).map(({ id, document }) => ({ kind, id, document })),
  );

  for (const { kind, id, document } of shipped) {
    const names = { kind: kind.kind, id };
    try {
      // One after the other, because a later one may refer to an earlier one.
      // oxlint-disable-next-line no-await-in-loop
      const result = await database.transaction().execute(async (tx) => {
        if ((await lockDefinition(tx, kind.kind, id)) !== undefined) return undefined;
        const definition = { kind, id, version: 1, document, actor: null };
        const applied = await applyDocument(tx, definition);
        if (applied.status === "refused") return applied;
        await storeDefinition(tx, definition, { at: clock(), hash: hashContent(document) });
        return undefined;
      });
      if (result !== undefined) {
        logger.error({ ...names, reasons: result.reasons }, "a shipped definition was refused");
      }
    } catch (error) {
      logger.error({ ...names, err: error }, "a shipped definition was not applied");
    }
  }
}

const PAGE_SIZE = 50;
const jsonSchema = z.json();

interface InForce {
  readonly id: string;
  readonly version: number;
  readonly document: JsonValue;
  readonly acceptedAt: string;
}

/** The documents of a kind that are in force, or only the one with `id`. */
export async function readDefinitions(
  database: Database,
  kind: DefinitionKindName,
  { id, after }: { readonly id?: string | undefined; readonly after?: string | undefined },
): Promise<{ entries: InForce[]; next: string | null }> {
  let query = database
    .selectFrom("platform.definition")
    .select(["id", "version", "document", "accepted_at"])
    .where("kind", "=", kind)
    .orderBy("id")
    .limit(PAGE_SIZE + 1);
  if (id !== undefined) query = query.where("id", "=", id);
  else if (after !== undefined) query = query.where("id", ">", after);
  const rows = await query.execute();
  const entries = rows.slice(0, PAGE_SIZE).map((row) => ({
    id: row.id,
    version: row.version,
    document: jsonSchema.parse(row.document),
    acceptedAt: row.accepted_at.toISOString(),
  }));
  return { entries, next: rows.length > PAGE_SIZE ? (entries.at(-1)?.id ?? null) : null };
}

/** Checks the document and hands it to its module. A refusal leaves nothing of the module behind. */
async function applyDocument(
  tx: Transaction,
  { kind, document, ...rest }: Publication,
): Promise<{ readonly status: "accepted" } | Refused> {
  if (document === null && !kind.withdrawable) {
    const message = `A document of the kind ${kind.kind} cannot be withdrawn`;
    return {
      status: "refused",
      reasons: [{ field: "", code: "withdrawal_not_possible", message }],
    };
  }
  const parsed =
    document === null
      ? ({ status: "valid", document: null } as const)
      : parseDocument(kind.schema, document);
  if (parsed.status === "refused") return parsed;

  const definition = { kind: kind.kind, document: parsed.document, ...rest };
  return undoIfRefused(tx, () => kind.applyDefinition(tx, definition));
}

/** Runs a function of a module, and leaves nothing of it behind if it refuses. */
async function undoIfRefused<Result extends { readonly status: string }>(
  tx: Transaction,
  run: () => Promise<Result>,
): Promise<Result> {
  await sql`savepoint module`.execute(tx);
  const result = await run();
  if (result.status === "refused") await sql`rollback to savepoint module`.execute(tx);
  return result;
}

async function lockDefinition(tx: Transaction, kind: DefinitionKindName, id: string) {
  // The row may not exist yet, so the lock is not on the row. Nothing else is locked before it.
  await sql`
    select pg_advisory_xact_lock(hashtextextended(${`definition:${kind}:${id}`}, 0))`.execute(tx);
  return tx
    .selectFrom("platform.definition")
    .select(["version", "content_hash", "accepted_at"])
    .where("kind", "=", kind)
    .where("id", "=", id)
    .executeTakeFirst();
}

async function storeDefinition(
  tx: Transaction,
  { kind, id, version, document, actor }: Publication,
  { at, hash }: { readonly at: Date; readonly hash: Buffer },
): Promise<void> {
  const row = {
    version,
    document: document === null ? null : JSON.stringify(document),
    content_hash: hash,
    accepted_at: at,
    administrator_id: actor?.administratorId ?? null,
    administrator_name: actor?.name ?? null,
  };
  await tx
    .insertInto("platform.definition")
    .values({ kind: kind.kind, id, ...row })
    .onConflict((conflict) => conflict.columns(["kind", "id"]).doUpdateSet(row))
    .execute();
}

/** Equal for the same JSON value, whatever the order of its fields. */
function hashContent(document: JsonValue): Buffer {
  return createHash("sha256")
    .update(JSON.stringify(sortKeys(document)))
    .digest();
}

function sortKeys(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value !== "object" || value === null) return value;
  const entries = Object.entries(value).toSorted(([one], [other]) => (one < other ? -1 : 1));
  return Object.fromEntries(entries.map(([key, nested]) => [key, sortKeys(nested)]));
}
