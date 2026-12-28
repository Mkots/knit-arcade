import {
  BlocksFeature,
  BoldFeature,
  FixedToolbarFeature,
  HeadingFeature,
  ItalicFeature,
  lexicalEditor,
  LinkFeature,
  OrderedListFeature,
  ParagraphFeature,
  UnorderedListFeature,
} from "@payloadcms/richtext-lexical";
import type { Field } from "payload";
import { z } from "zod";

import type { DocumentPart } from "./parts.ts";
import { pictureFields } from "./picture-field.ts";
import { blocksDraftSchema, keepBlocks, LINK_TYPES, PICTURE, readBlocks } from "./rich-text.ts";
import { targetField } from "./target.ts";

/** An incomplete link can be saved. The platform finds what is missing. */
const linkFields: Field[] = [
  { name: "text", type: "text", label: "Text", required: true },
  {
    name: "linkType",
    type: "radio",
    label: "Leads to",
    required: true,
    defaultValue: LINK_TYPES.outside,
    options: [
      { value: LINK_TYPES.outside, label: "Another site" },
      { value: LINK_TYPES.inside, label: "A place in the arcade" },
    ],
  },
  {
    name: "url",
    type: "text",
    label: "Address",
    admin: {
      description: "It starts with https://",
      condition: (_data, siblings) => siblings?.["linkType"] !== LINK_TYPES.inside,
    },
  },
  targetField(
    "target",
    "Place in the arcade",
    (_data, siblings) => siblings?.["linkType"] === LINK_TYPES.inside,
  ),
];

/** Offers only what a page can have, so that nothing gets lost on the way to the players. */
const createEditor = () =>
  lexicalEditor({
    features: [
      ParagraphFeature(),
      HeadingFeature({ enabledHeadingSizes: ["h2", "h3"] }),
      BoldFeature(),
      ItalicFeature(),
      UnorderedListFeature(),
      OrderedListFeature(),
      LinkFeature({ fields: linkFields, disableAutoLinks: true, enabledCollections: [] }),
      BlocksFeature({
        blocks: [
          {
            slug: PICTURE,
            labels: { singular: "Picture", plural: "Pictures" },
            fields: pictureFields(PICTURE, "Picture"),
          },
        ],
      }),
      FixedToolbarFeature(),
    ],
  });

/** A text with headings, lists, links and pictures, in each language. */
export const richText = ({
  label,
  description,
}: {
  readonly label: string;
  readonly description: string;
}): DocumentPart => ({
  fields: (name) => [
    {
      name,
      type: "richText",
      localized: true,
      label,
      admin: { description },
      editor: createEditor(),
    },
  ],
  read: (row, name) => {
    const texts = z.object({ en: z.unknown() }).nullish().parse(row[name]);
    const { blocks, reasons } = readBlocks(texts?.en);
    return {
      value: blocks === null ? null : { en: blocks },
      reasons: reasons.map(({ field, code, message }) => ({
        field: `${name}.en.${field}`,
        code,
        message,
      })),
    };
  },
  keep: (value, name) => {
    const { en = null } = z.object({ en: z.unknown() }).nullish().parse(value) ?? {};
    return { [name]: en === null ? null : keepBlocks(en) };
  },
  draft: z.strictObject({ en: blocksDraftSchema.nullable() }).nullable(),
});
