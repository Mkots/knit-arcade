import { bannerDocumentSchema } from "@knit-arcade/contracts";

import { choice, integer, moment, optionalGroup } from "../parts.ts";
import { target } from "../target.ts";

/** Where a banner or a promo tile leads, who sees it, and when. */
export const conditions = {
  target: target({ label: "Target" }),
  audience: choice({
    label: "Audience",
    options: bannerDocumentSchema.shape.audience.options,
  }),
  levels: optionalGroup(
    {
      label: "Levels",
      description: "Only for the audience players. Empty means that every level sees it",
    },
    {
      from: integer({ label: "From level", description: "From 1 to 60" }),
      to: integer({ label: "To level", description: "From 1 to 60" }),
    },
  ),
  startsAt: moment({ label: "Start", description: "Empty means at once" }),
  endsAt: moment({ label: "End", description: "Empty means that it has no end" }),
  priority: integer({ label: "Priority", description: "From 0 to 100, the highest first" }),
};
