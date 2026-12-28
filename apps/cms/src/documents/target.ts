import { type JsonValue, PLACES } from "@knit-arcade/contracts";
import type { Condition, Field } from "payload";
import { z } from "zod";

import type { DocumentPart } from "./parts.ts";

const KINDS = [
  { value: "place", label: "A page of the arcade" },
  { value: "game", label: "A game" },
  { value: "tournament", label: "A tournament" },
  { value: "page", label: "An editorial page" },
] as const;

const targetRowSchema = z.object({
  kind: z.string().nullish(),
  place: z.string().nullish(),
  /** Payload keeps the name `id` for itself. */
  identifier: z.string().trim().nullish(),
});

const isPlace: Condition = (_data, siblings) => siblings?.["kind"] === "place";
const hasIdentifier: Condition = (_data, siblings) =>
  Boolean(siblings?.["kind"]) && siblings?.["kind"] !== "place";

/** The place inside of the arcade to which something leads. */
export function targetField(name: string, label: string, condition?: Condition): Field {
  return {
    name,
    type: "group",
    label,
    admin: condition === undefined ? {} : { condition },
    fields: [
      { name: "kind", type: "select", label: "Leads to", options: [...KINDS] },
      {
        name: "place",
        type: "select",
        label: "Page of the arcade",
        options: [...PLACES],
        admin: { condition: isPlace },
      },
      {
        name: "identifier",
        type: "text",
        label: "Identifier",
        admin: {
          condition: hasIdentifier,
          description:
            "Of a game its identifier, such as memory-grid. Of a tournament or a page the last part of its address in the CMS",
        },
      },
    ],
  };
}

export function readTarget(row: unknown): JsonValue {
  const { kind, place, identifier } = targetRowSchema.nullish().parse(row) ?? {};
  if (!kind) return null;
  return { kind, id: (kind === "place" ? place : identifier) || null };
}

const PLACE_NAMES: readonly string[] = PLACES;

export const targetDraftSchema = z
  .strictObject({ kind: z.enum(KINDS.map(({ value }) => value)), id: z.string().nullish() })
  .refine(({ kind, id }) => kind !== "place" || !id || PLACE_NAMES.includes(id), {
    path: ["id"],
    error: `Must be one of ${PLACES.join(", ")}`,
  })
  .nullable();

/** The values of the fields for a target. Those that it does not need are emptied. */
export function keepTarget(target: unknown): Record<string, JsonValue> {
  const value = z.object({ kind: z.string(), id: z.string().nullish() }).nullish().parse(target);
  const { kind = null, id = null } = value ?? {};
  return {
    kind,
    place: kind === "place" ? id : null,
    identifier: kind === "place" ? null : id,
  };
}

export const target = ({ label }: { readonly label: string }): DocumentPart => ({
  fields: (name) => [targetField(name, label)],
  read: (row, name) => ({ value: readTarget(row[name]), reasons: [] }),
  keep: (value, name) => ({ [name]: keepTarget(value) }),
  draft: targetDraftSchema,
});
