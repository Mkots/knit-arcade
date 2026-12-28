import { bannerDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { group, localizedText, picture } from "../parts.ts";
import { conditions } from "./announcement-parts.ts";

export const banners = createDocumentKind({
  kind: "banner",
  slug: "banners",
  labels: { singular: "Banner", plural: "Banners" },
  title: "title",
  schema: bannerDocumentSchema,
  parts: {
    title: localizedText({ label: "Title", description: "At most 60 characters" }),
    text: localizedText({ label: "Text", description: "At most 140 characters", isLong: true }),
    button: localizedText({ label: "Button", description: "At most 24 characters" }),
    pictures: group(
      {
        label: "Pictures",
        description: "At most 300 KB each, and both with the same text alternative",
      },
      {
        phone: picture({ label: "For phones, 4:3 and at least 800 pixels wide" }),
        desktop: picture({ label: "For large screens, 3:1 and at least 1920 pixels wide" }),
      },
    ),
    ...conditions,
  },
});
