import {
  GamesSymbol,
  LobbySymbol,
  ProfileSymbol,
  RankingsSymbol,
  RewardsSymbol,
  SettingsSymbol,
  ShopSymbol,
  TournamentsSymbol,
  WalletSymbol,
} from "@knit-arcade/ui";

import type { destinationTexts } from "../../texts/shell.ts";

/** A part of the platform. The identifier is also the name of its text. */
export type DestinationId = keyof typeof destinationTexts.en;

/** The entries of the bar at the bottom of a small screen. */
export const BAR_DESTINATIONS = [
  { id: "lobby", to: "/", Symbol: LobbySymbol },
  { id: "games", to: "/games", Symbol: GamesSymbol },
  { id: "tournaments", to: "/tournaments", Symbol: TournamentsSymbol },
  { id: "rewards", to: "/rewards", Symbol: RewardsSymbol },
  { id: "profile", to: "/profile", Symbol: ProfileSymbol },
] as const;

/** All others. A small screen has them in the menu of the header. */
export const MENU_DESTINATIONS = [
  { id: "rankings", to: "/rankings", Symbol: RankingsSymbol },
  { id: "shop", to: "/shop", Symbol: ShopSymbol },
  { id: "wallet", to: "/wallet", Symbol: WalletSymbol },
  { id: "settings", to: "/settings", Symbol: SettingsSymbol },
] as const;

export type Destination = (typeof BAR_DESTINATIONS | typeof MENU_DESTINATIONS)[number];
