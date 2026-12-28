import { calendarDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { decoration, group, integer, list, localizedText, text } from "../parts.ts";

export const calendars = createDocumentKind({
  kind: "calendar",
  slug: "calendars",
  labels: { singular: "Reward calendar", plural: "Reward calendars" },
  title: "month",
  schema: calendarDocumentSchema,
  parts: {
    month: text({
      label: "Month",
      description: "Such as 2027-01. Each month has at most one calendar",
    }),
    title: localizedText({ label: "Title", description: "At most 60 characters" }),
    description: localizedText({
      label: "Description",
      description: "At most 300 characters",
      isLong: true,
    }),
    picture: decoration({ label: "Picture" }),
    days: list(
      {
        label: "Days",
        description:
          "Only the days with a text or a picture of their own. The rewards of a day are fixed",
      },
      group(
        { label: "Day" },
        {
          day: integer({ label: "Day of the month" }),
          text: localizedText({ label: "Text", description: "At most 120 characters" }),
          picture: decoration({ label: "Picture" }),
        },
      ),
    ),
  },
});
