import { isDeepStrictEqual } from "node:util";

import type { Reason } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

/** What a table of this module knows about an accepted document. */
interface Accepted {
  /** The identifier that players see. */
  readonly id: string;
  /** `null` for a game from the file of an operator, whose place the first document takes. */
  readonly document_id: string | null;
  readonly version: number;
  readonly definition: unknown;
}

interface Submitted {
  /** The name of the identifier in the document. */
  readonly field: string;
  readonly identifier: string;
  readonly documentId: string;
  readonly version: number;
  readonly document: unknown;
}

type Comparison<Row> =
  | { readonly status: "accepted" }
  | { readonly status: "refused"; readonly reasons: readonly Reason[] }
  /** A newer version. The reasons are those about its identifier. */
  | { readonly status: "newer"; readonly before: Row | undefined; readonly reasons: Reason[] };

/**
 * Lets two documents with the same identifier wait for each other. There may be no row yet that could be locked. The receiver
 * of publications already holds the lock of the document.
 */
export async function lockIdentifier(tx: Transaction, kind: string, id: string): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${`${kind}:${id}`}, 0))`.execute(tx);
}

/** Compares a document with the rows that have its number or its identifier. */
export function compareVersions<Row extends Accepted>(
  rows: readonly Row[],
  { field, identifier, documentId, version, document }: Submitted,
): Comparison<Row> {
  const own = rows.find((row) => row.document_id === documentId);
  // [impl:game-catalog/fr-005#1]
  if (own !== undefined && version <= own.version) {
    if (version === own.version && isDeepStrictEqual(own.definition, document)) {
      return { status: "accepted" };
    }
    const message = `Version ${own.version} is in force`;
    return { status: "refused", reasons: [{ field: "", code: "version_outdated", message }] };
  }

  // [impl:game-catalog/fr-004#1]
  const reasons: Reason[] = [];
  const holder = rows.find((row) => row.id === identifier && row.document_id !== documentId);
  if (holder !== undefined && holder.document_id !== null) {
    const message = `Another document has the identifier ${identifier}`;
    reasons.push({ field, code: "not_unique", message });
  }
  if (own !== undefined && own.id !== identifier) {
    const message = `This document was accepted with the identifier ${own.id}`;
    reasons.push({ field, code: "not_changeable", message });
  }
  const before = own ?? (holder?.document_id === null ? holder : undefined);
  return { status: "newer", before, reasons };
}
