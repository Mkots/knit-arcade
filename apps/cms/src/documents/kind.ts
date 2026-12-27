import type { DefinitionKindName, JsonValue, Reason } from "@knit-arcade/contracts";
import type { Field } from "payload";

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
