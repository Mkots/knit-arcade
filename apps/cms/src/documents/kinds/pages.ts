import { pageDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { localizedText, text } from "../parts.ts";
import { richText } from "../rich-text-field.ts";

export const pages = createDocumentKind({
  kind: "page",
  slug: "pages",
  labels: { singular: "Page", plural: "Pages" },
  title: "title",
  schema: pageDocumentSchema,
  parts: {
    slug: text({
      label: "Address",
      description:
        "At most 60 lower-case letters, digits and hyphens. It never changes after the first publication. The footer links to about, help, tournament-rules, privacy and terms",
    }),
    title: localizedText({ label: "Title", description: "At most 60 characters" }),
    description: localizedText({
      label: "Description",
      description: "At most 160 characters, for search engines",
      isLong: true,
    }),
    blocks: richText({
      label: "Text",
      description: "At most 200 parts and 50 000 characters. A picture has at most 300 KB",
    }),
  },
});
