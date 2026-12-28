import { SEASON_THEMES, seasonDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { choice, localizedText, text } from "../parts.ts";

export const seasons = createDocumentKind({
  kind: "season",
  slug: "seasons",
  labels: { singular: "Season", plural: "Seasons" },
  title: "name",
  schema: seasonDocumentSchema,
  parts: {
    seasonId: text({
      label: "Month",
      description:
        "Such as 2027-02. Each month has at most one document, and it never changes after the first publication",
    }),
    name: localizedText({ label: "Name", description: "From 3 to 60 characters" }),
    description: localizedText({
      label: "Description",
      description: "At most 500 characters. It can stay empty",
      isLong: true,
    }),
    theme: choice({ label: "Theme", options: SEASON_THEMES }),
    levelTrackId: text({
      label: "Level track",
      description:
        "The last part of its address in the CMS. Empty means the default one. It is fixed from one minute before the start of the season",
    }),
  },
});
