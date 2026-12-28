import { tournamentKindSchema, tournamentDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import { choice, integer, localizedText, moment, picture, texts } from "../parts.ts";

export const tournaments = createDocumentKind({
  kind: "tournament",
  slug: "tournaments",
  labels: { singular: "Tournament", plural: "Tournaments" },
  title: "name",
  schema: tournamentDocumentSchema,
  parts: {
    name: localizedText({ label: "Name", description: "At most 40 characters" }),
    description: localizedText({
      label: "Description",
      description: "At most 1000 characters. It can stay empty",
      isLong: true,
    }),
    picture: picture({ label: "Picture, at most 300 KB" }),
    kind: choice({
      label: "Kind",
      options: tournamentKindSchema.options,
      description:
        "A daily one lasts one day from 00:00 UTC, a weekly one seven days from a Monday at 00:00 UTC, and a free one between 1 hour and 14 days. Everything below, and the kind, is fixed after the first entry",
    }),
    gameIds: texts({
      label: "Games",
      description: "One to three identifiers of published games, such as memory-grid",
    }),
    startsAt: moment({
      label: "Start",
      description: "In your time zone, and later than now",
    }),
    endsAt: moment({
      label: "End",
      description: "In your time zone. It does not belong to the tournament any more",
    }),
    entryBeads: integer({ label: "Entry in beads", description: "50, 100 or 200" }),
  },
});
