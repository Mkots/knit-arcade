import {
  type Addresses,
  describeCatalogSettings,
  startApplications,
} from "@knit-arcade/test-services/applications";

import { API, GAME_SERVER, INTERNAL_API, MEDIA, WEB } from "./addresses.ts";

const ADDRESSES: Addresses = {
  web: WEB,
  api: API,
  internalApi: INTERNAL_API,
  media: MEDIA,
  gameServer: GAME_SERVER,
};

/** What decides about games, for the command that publishes definitions. */
export const CATALOG_SETTINGS = describeCatalogSettings(ADDRESSES);

/** A game of the list for developers starts at its address. One of the catalog only starts with a choice on its own page. */
export const LISTED_GAME = {
  id: "laboratory",
  title: "Laboratory",
  entryUrl: `${MEDIA}/game/`,
  protocolVersions: [1],
  capabilities: ["play"],
};

export const startLaboratoryApplications = () =>
  startApplications({ suite: "pages", addresses: ADDRESSES, games: [LISTED_GAME] });
