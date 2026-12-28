import { promotionDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { localizedText, picture } from "../parts.ts";
import { conditions } from "./announcement-parts.ts";

export const promotions = createDocumentKind({
  kind: "promotion",
  slug: "promotions",
  labels: { singular: "Promo tile", plural: "Promo tiles" },
  title: "title",
  schema: promotionDocumentSchema,
  parts: {
    title: localizedText({ label: "Title", description: "At most 40 characters" }),
    text: localizedText({ label: "Text", description: "At most 80 characters", isLong: true }),
    picture: picture({ label: "Picture, 3:2, at least 600 pixels wide and at most 100 KB" }),
    ...conditions,
  },
});
