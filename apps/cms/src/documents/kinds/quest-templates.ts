import { questKindSchema, questTemplateDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { choice, localizedText, toggle } from "../parts.ts";

export const questTemplates = createDocumentKind({
  kind: "quest-template",
  slug: "quest-templates",
  labels: { singular: "Quest template", plural: "Quest templates" },
  title: "text",
  schema: questTemplateDocumentSchema,
  parts: {
    kind: choice({
      label: "Kind",
      options: questKindSchema.options,
      description: "Each one has one template. Fixed after the first publication",
    }),
    enabled: toggle({
      label: "New quests can have this kind",
      description:
        "At least three of play_sessions, total_performance, reach_performance and favourite_game have to stay on",
      isOn: true,
    }),
    text: localizedText({
      label: "Text",
      description:
        "At most 120 characters, with {target} once. The kinds reach_performance, favourite_game and rare_game also need {game} once",
    }),
  },
});
