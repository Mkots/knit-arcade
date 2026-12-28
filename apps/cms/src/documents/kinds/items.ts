import { itemDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { choice, localizedText, moment, picture } from "../parts.ts";

const { type, rarity, origin } = itemDocumentSchema.shape;

export const items = createDocumentKind({
  kind: "item",
  slug: "items",
  labels: { singular: "Item", plural: "Items" },
  title: "name",
  schema: itemDocumentSchema,
  parts: {
    name: localizedText({ label: "Name", description: "At most 40 characters" }),
    description: localizedText({
      label: "Description",
      description: "At most 200 characters",
      isLong: true,
    }),
    type: choice({
      label: "Type",
      options: type.options,
      description: "Fixed after the first publication",
    }),
    rarity: choice({
      label: "Rarity",
      options: rarity.options,
      description: "Decides the price. Fixed after the first publication",
    }),
    origin: choice({
      label: "Origin",
      options: origin.options,
      description:
        "For sale in the shop, or a reward of a level. The starter set cannot grow. Fixed after the first publication",
    }),
    picture: picture({ label: "Picture" }),
    saleStartsAt: moment({
      label: "Start of the sale",
      description: "Only for an item of the shop, which needs it",
    }),
    saleEndsAt: moment({
      label: "End of the sale",
      description: "Only for an item of the shop. Empty means that the sale has no end",
    }),
  },
});
