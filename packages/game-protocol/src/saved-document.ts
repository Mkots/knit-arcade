import { z } from "zod";

import { isPlainObject, measureJson } from "./json.ts";

/** As JSON in UTF-8, without optional white space. */
const MAX_DOCUMENT_BYTES = 65_536;
/** The document itself is level 1. */
const MAX_DOCUMENT_DEPTH = 32;

const revisionSchema = z.int().nonnegative();
const formatVersionSchema = z.int().min(1).max(1_000_000);
const documentSchema = z.record(z.string(), z.unknown());

/** What a game saves. `checkDocument` has the rules for its content. */
export const saveSchema = z.object({
  document: documentSchema,
  formatVersion: formatVersionSchema,
  /** The revision of the last load, save or conflict. */
  expectedRevision: revisionSchema,
});

/** What a load finds. The revision is above 0 without a document after a deletion. */
export const savedDocumentSchema = z.union([
  z.object({
    revision: revisionSchema,
    formatVersion: formatVersionSchema,
    document: documentSchema,
    savedAt: z.iso.datetime(),
  }),
  z.object({
    revision: revisionSchema,
    formatVersion: z.null(),
    document: z.null(),
    savedAt: z.null(),
  }),
]);

export type SavedDocument = z.infer<typeof savedDocumentSchema>;

/** Checks the rules for a document that a schema cannot express. */
// [impl:game-storage/fr-005#1]
export function checkDocument(document: unknown): "valid" | "invalid" | "too_large" {
  const size = measureJson(document);
  if (size === undefined || !isPlainObject(document)) return "invalid";
  if (size > MAX_DOCUMENT_BYTES) return "too_large";
  return isDeeperThan(document, MAX_DOCUMENT_DEPTH) ? "invalid" : "valid";
}

function isDeeperThan(value: unknown, levels: number): boolean {
  if (typeof value !== "object" || value === null) return false;
  if (levels === 0) return true;
  return Object.values(value).some((field) => isDeeperThan(field, levels - 1));
}
