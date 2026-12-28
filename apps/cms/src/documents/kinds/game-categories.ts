import { gameCategoryDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { integer, localizedText, text } from "../parts.ts";

export const gameCategories = createDocumentKind({
  kind: "game-category",
  slug: "game-categories",
  labels: { singular: "Game category", plural: "Game categories" },
  title: "name",
  schema: gameCategoryDocumentSchema,
  parts: {
    categoryId: text({
      label: "Identifier",
      description: "2 to 40 lower-case letters, digits and hyphens. It never changes",
    }),
    name: localizedText({ label: "Name", description: "At most 40 characters" }),
    position: integer({ label: "Position", description: "From 0 to 9999, the lowest first" }),
  },
});
