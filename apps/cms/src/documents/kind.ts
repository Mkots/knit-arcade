import type { DefinitionKindName, JsonValue, Reason } from "@knit-arcade/contracts";
import type { Field } from "payload";

import { type DocumentParts, fieldsOf, keepParts, readParts, rowSchema } from "./parts.ts";

/** How one kind of document is edited, and how its row becomes the document that the platform receives. */
export interface DocumentKind {
  readonly kind: DefinitionKindName;
  /** The name of the collection. */
  readonly slug: string;
  readonly labels: { readonly singular: string; readonly plural: string };
  readonly title?: string;
  /** The identifier of the only document, for a kind that has exactly one. */
  readonly onlyId?: string;
  /** No field is `required`, because a draft can be incomplete. */
  readonly fields: readonly Field[];
  /** `row` has every language of a text and the pictures that it refers to. */
  toDocument(row: unknown): DocumentDraft;
  /** The values of the fields for a document that is in force. */
  fromDocument(document: unknown): Record<string, JsonValue>;
}

interface DocumentDraft {
  readonly document: JsonValue;
  /** What only the CMS can know, such as a picture without its text alternative. The platform finds everything else. */
  readonly reasons: readonly Reason[];
}

/** What the names of the fields, and the parts of the document behind them, say about a kind. */
interface KindDescription extends Omit<DocumentKind, "fields" | "toDocument" | "fromDocument"> {
  /** In the order of the form, by the names of the fields in the document. */
  readonly parts: DocumentParts;
}

/** A kind whose form has exactly the fields of its document. */
export function createDocumentKind({ parts, ...rest }: KindDescription): DocumentKind {
  return {
    ...rest,
    fields: fieldsOf(parts),
    toDocument: (row) => readParts(parts, rowSchema.parse(row)),
    fromDocument: (document) => keepParts(parts, rowSchema.parse(document)),
  };
}
