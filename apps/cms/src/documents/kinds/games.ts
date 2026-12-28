import { gameDocumentSchema } from "@knit-arcade/contracts";

import { createDocumentKind } from "../kind.ts";
import {
  choice,
  choices,
  group,
  integer,
  integers,
  list,
  localizedText,
  picture,
  text,
  texts,
} from "../parts.ts";

const { inputs, state } = gameDocumentSchema.shape;

export const games = createDocumentKind({
  kind: "game",
  slug: "games",
  labels: { singular: "Game", plural: "Games" },
  title: "title",
  schema: gameDocumentSchema,
  parts: {
    gameId: text({
      label: "Identifier",
      description: "2 to 40 lower-case letters, digits and hyphens. It never changes",
    }),
    title: localizedText({ label: "Title", description: "At most 40 characters" }),
    state: choice({
      label: "State",
      options: state.options,
      description: "Visitors only find a published game. A retired one never comes back",
    }),
    categoryId: text({
      label: "Category",
      description: "The identifier of a category that was published",
    }),
    position: integer({ label: "Position", description: "From 0 to 9999, the lowest first" }),
    shortDescription: localizedText({
      label: "Short description",
      description: "At most 160 characters, for the card and for search engines",
      isLong: true,
    }),
    description: localizedText({
      label: "Description",
      description: "At most 4000 characters. An empty line starts a new paragraph",
      isLong: true,
    }),
    controls: localizedText({
      label: "Controls",
      description: "At most 1000 characters",
      isLong: true,
    }),
    inputs: choices({ label: "Ways of input", options: inputs.element.options }),
    cover: group(
      { label: "Cover" },
      {
        landscape: picture({ label: "Landscape, wider than high" }),
        square: picture({ label: "Square" }),
      },
    ),
    screenshots: list(
      { label: "Pictures of the game", description: "At most 5" },
      picture({ label: "Picture" }),
    ),
    entryUrl: text({
      label: "Address",
      description: "Encrypted, and on an origin that the operator trusts",
    }),
    protocolVersions: integers({ label: "Versions of the game protocol" }),
    capabilities: texts({
      label: "Capabilities",
      description: "What the game may ask the platform for",
    }),
    module: group(
      { label: "Rules on the Game Server" },
      {
        id: text({
          label: "Identifier of the rules",
          description: "The same as the identifier of the game",
        }),
        major: integer({ label: "Main version" }),
      },
    ),
    maxScore: integer({ label: "Highest possible score", description: "From 1 to 1 000 000" }),
    minDurationSeconds: integer({
      label: "Shortest duration of a completed session in seconds",
      description: "From 0 to 900",
    }),
  },
});
