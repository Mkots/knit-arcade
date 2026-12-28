import type { JsonValue, Reason } from "@knit-arcade/contracts";
import { z } from "zod";

import { keepPicture, pictureDraftSchema, readPicture } from "./picture-field.ts";
import { keepTarget, readTarget, targetDraftSchema } from "./target.ts";

/** The names of the block and its field for a picture between the paragraphs. */
export const PICTURE = "picture";

/** What a link of the editor leads to. The editor itself creates `custom` ones. */
export const LINK_TYPES = { outside: "custom", inside: "target" } as const;

const FORMAT = { bold: 1, italic: 2 } as const;

const nodeSchema = z.looseObject({
  type: z.string(),
  get children() {
    return z.array(nodeSchema).default([]);
  },
});
type Node = z.infer<typeof nodeSchema>;

const stateSchema = z.object({ root: nodeSchema });
const textSchema = z.object({ text: z.string(), format: z.number().default(0) });
const linkSchema = z.object({
  fields: z.looseObject({ linkType: z.string(), url: z.string().trim().nullish() }),
});

type Piece = Readonly<Record<string, JsonValue>>;

interface ReadBlock {
  readonly block: JsonValue;
  /** Their fields are places inside of the block. */
  readonly reasons?: readonly Reason[];
}

/** The text of the editor as the closed list of blocks that the platform knows. */
export function readBlocks(state: unknown): {
  readonly blocks: JsonValue;
  readonly reasons: readonly Reason[];
} {
  if (state === null || state === undefined) return { blocks: null, reasons: [] };
  const read = stateSchema
    .parse(state)
    .root.children.filter((node) => !isEmptyParagraph(node))
    .map(readBlock);
  return {
    blocks: read.map(({ block }) => block),
    reasons: read.flatMap(({ reasons = [] }, index) =>
      reasons.map((reason) => ({ ...reason, field: `${index}.${reason.field}` })),
    ),
  };
}

/** The editor always has one at the end, and people use others as a distance. */
const isEmptyParagraph = ({ type, children }: Node) =>
  type === "paragraph" && children.length === 0;

function readBlock(node: Node): ReadBlock {
  switch (node.type) {
    case "heading":
      return {
        block: {
          kind: "heading",
          level: Number(z.string().parse(node["tag"]).slice(1)),
          content: readContent(node.children),
        },
      };
    case "paragraph":
      return { block: { kind: "paragraph", content: readContent(node.children) } };
    case "list":
      return readList(node);
    case "block": {
      const { picture, reasons } = readPicture(node["fields"], PICTURE);
      return { block: { kind: "picture", picture }, reasons };
    }
    default:
      // The platform refuses it with a reason.
      return { block: { kind: node.type } };
  }
}

function readList(node: Node): ReadBlock {
  const nested = node.children.findIndex(({ children }) =>
    children.some(({ type }) => type === "list"),
  );
  return {
    block: {
      kind: "list",
      ordered: node["listType"] === "number",
      items: node.children.map(({ children }) => readContent(children)),
    },
    reasons:
      nested === -1
        ? []
        : [
            {
              field: `items.${nested}`,
              code: "content_not_allowed",
              message: "A list cannot have another list inside",
            },
          ],
  };
}

function readContent(nodes: readonly Node[], link: Piece = {}): Piece[] {
  return nodes.flatMap((node): Piece[] => {
    if (node.type === "link") return readContent(node.children, readLink(node));
    if (node.type === "linebreak") return [{ text: "\n", ...link }];
    const { data } = textSchema.safeParse(node);
    if (data === undefined) return [];
    const { text, format } = data;
    return [
      {
        text,
        ...((format & FORMAT.bold) === 0 ? {} : { bold: true }),
        ...((format & FORMAT.italic) === 0 ? {} : { italic: true }),
        ...link,
      },
    ];
  });
}

function readLink(node: Node): Piece {
  const { fields } = linkSchema.parse(node);
  return fields.linkType === LINK_TYPES.inside
    ? { target: readTarget(fields["target"]) }
    : { href: fields.url ?? "" };
}

const pieceSchema = z
  .strictObject({
    text: z.string(),
    bold: z.boolean().default(false),
    italic: z.boolean().default(false),
    target: targetDraftSchema.optional(),
    href: z.string().optional(),
  })
  .refine(({ target, href }) => target === undefined || href === undefined, {
    path: ["href"],
    error: "A link has only one target",
  });
const contentSchema = z.array(pieceSchema);
/** The blocks that the editor can show. They can be incomplete, and nothing in them would get lost. */
export const blocksDraftSchema = z.array(
  z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("heading"),
      level: z.literal([2, 3]),
      content: contentSchema,
    }),
    z.strictObject({ kind: z.literal("paragraph"), content: contentSchema }),
    z.strictObject({
      kind: z.literal("list"),
      ordered: z.boolean(),
      items: z.array(contentSchema),
    }),
    z.strictObject({
      kind: z.literal("picture"),
      picture: pictureDraftSchema,
    }),
  ]),
);

type JsonObject = Record<string, JsonValue>;

/** The state of the editor for the blocks of a document. */
export function keepBlocks(blocks: unknown): JsonValue {
  const children = blocksDraftSchema.parse(blocks).map((block, index): JsonObject => {
    switch (block.kind) {
      case "heading":
        return createElement("heading", keepContent(block.content), { tag: `h${block.level}` });
      case "paragraph":
        return createElement("paragraph", keepContent(block.content), { textFormat: 0 });
      case "list":
        return createElement(
          "list",
          block.items.map((item, position) =>
            createElement("listitem", keepContent(item), { value: position + 1 }),
          ),
          {
            listType: block.ordered ? "number" : "bullet",
            tag: block.ordered ? "ol" : "ul",
            start: 1,
          },
        );
      case "picture":
        return {
          type: "block",
          version: 2,
          format: "",
          fields: {
            id: `kept-${index}`,
            blockName: "",
            blockType: PICTURE,
            ...keepPicture(PICTURE, block.picture),
          },
        };
    }
  });
  return { root: createElement("root", children) };
}

function createElement(type: string, children: JsonValue[], more: JsonObject = {}): JsonObject {
  return { type, version: 1, direction: null, format: "", indent: 0, children, ...more };
}

function keepContent(content: z.infer<typeof contentSchema>): JsonObject[] {
  return content.map(({ text, bold, italic, target, href }) => {
    const node =
      text === "\n"
        ? { type: "linebreak", version: 1 }
        : {
            type: "text",
            version: 1,
            text,
            format: (bold ? FORMAT.bold : 0) + (italic ? FORMAT.italic : 0),
            detail: 0,
            mode: "normal",
            style: "",
          };
    if (target === undefined && href === undefined) return node;
    const fields: JsonObject =
      target === undefined
        ? { linkType: LINK_TYPES.outside, url: href ?? "" }
        : { linkType: LINK_TYPES.inside, target: keepTarget(target) };
    return createElement("link", [node], { version: 3, fields });
  });
}
