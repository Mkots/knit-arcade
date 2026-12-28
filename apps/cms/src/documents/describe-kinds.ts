import {
  DEFINITION_KINDS,
  type describedKindSchema,
  type documentKindSchema,
  type documentKindsSchema,
} from "@knit-arcade/contracts";
import type { Endpoint, Field } from "payload";
import { z } from "zod";

import { actorOf } from "../administrators/permissions.ts";
import type { Actor } from "../platform/proof.ts";
import { refuse } from "../platform/respond.ts";
import { hasPreview } from "../publications/preview.ts";
import type { DocumentKind } from "./kind.ts";

type JsonSchema = z.core.JSONSchema.BaseSchema;

/** `GET /document-kinds` and `/document-kinds/<name>`: what a program has to know to write documents. */
// [impl:cms-cli/fr-007#1]
export function createKindEndpoints(kinds: readonly DocumentKind[]): Endpoint[] {
  return [
    {
      path: "/document-kinds",
      method: "get",
      handler: (req) => {
        const actor = actorOf(req);
        const answer: z.infer<typeof documentKindsSchema> = {
          kinds: kinds.map((kind) => describeKind(kind, actor)),
        };
        return Response.json(answer);
      },
    },
    {
      path: "/document-kinds/:name",
      method: "get",
      handler: (req) => {
        const actor = actorOf(req);
        const kind = kinds.find(({ slug }) => slug === req.routeParams?.["name"]);
        if (kind === undefined) return refuse(404, "This kind does not exist");
        const answer: z.infer<typeof describedKindSchema> = {
          ...describeKind(kind, actor),
          schema: describeDocument(kind),
        };
        return Response.json(answer);
      },
    },
  ];
}

function describeKind(
  kind: DocumentKind,
  { permissions }: Actor,
): z.infer<typeof documentKindSchema> {
  const { edit, publish, withdrawable } = DEFINITION_KINDS[kind.kind];
  return {
    name: kind.slug,
    kind: kind.kind,
    label: kind.labels.plural,
    title: kind.title ?? null,
    single: kind.onlyId ?? null,
    withdrawable,
    previewable: hasPreview(kind),
    mayEdit: permissions.includes(edit),
    mayPublish: permissions.includes(publish),
  };
}

/** The document that can be published, as a JSON Schema with the hints of the form. A rule that it cannot express is left out. */
function describeDocument({
  schema,
  fields,
}: Pick<DocumentKind, "schema" | "fields">): z.infer<typeof describedKindSchema>["schema"] {
  const described = toJsonSchema(schema);
  addHints(described, fields);
  return z.record(z.string(), z.json()).parse(described);
}

const toJsonSchema = (schema: z.core.$ZodType): JsonSchema =>
  z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
    override: ({ zodSchema, jsonSchema }) => {
      if (zodSchema instanceof z.ZodObject && "path" in zodSchema.shape && "alt" in zodSchema.shape)
        replace(jsonSchema, describePicture({ ...jsonSchema }));
      // Of two schemas in a row, the second one says more. The first one only has a better message.
      if (zodSchema instanceof z.ZodPipe && !(zodSchema.out instanceof z.ZodTransform)) {
        const { $schema: _, ...second } = toJsonSchema(zodSchema.out);
        replace(jsonSchema, second);
      }
    },
  });

const describePicture = (stored: JsonSchema): JsonSchema => ({
  anyOf: [
    {
      type: "object",
      properties: {
        id: {
          type: "string",
          format: "uuid",
          description: "The identifier of an uploaded picture",
        },
      },
      required: ["id"],
      additionalProperties: false,
    },
    {
      ...stored,
      description: "A picture that came from the platform. It can only be sent back unchanged",
    },
  ],
});

/** The same object is already a part of the whole schema. */
function replace(target: JsonSchema, source: JsonSchema): void {
  for (const name of Object.keys(target)) delete target[name];
  Object.assign(target, source);
}

const hintSchema = z.object({
  name: z.string(),
  label: z.string().optional(),
  admin: z.object({ description: z.string().optional() }).optional(),
});

/** The form explains limits that depend on something else. */
function addHints(schema: JsonSchema, fields: readonly Field[]): void {
  const properties = findProperties(schema);
  for (const field of fields) {
    const { data: hint } = hintSchema.safeParse(field);
    if (hint === undefined) continue;
    const property = properties[hint.name === "identifier" ? "id" : hint.name];
    if (typeof property !== "object") continue;
    property.description = [hint.label, hint.admin?.description]
      .filter((text) => text !== undefined)
      .join(". ");
    if (field.type === "group") addHints(property, field.fields);
  }
}

/** Those of an object, also if it can be `null`. */
function findProperties({ properties, anyOf = [] }: JsonSchema) {
  return properties ?? anyOf.find((option) => option.properties !== undefined)?.properties ?? {};
}
