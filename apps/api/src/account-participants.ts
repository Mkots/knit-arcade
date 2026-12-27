import { achievementsParticipant } from "./modules/achievements/index.ts";
import { createAuditParticipant } from "./modules/administration/index.ts";
import { questsParticipant } from "./modules/daily-quests/index.ts";
import { rewardsParticipant } from "./modules/daily-rewards/index.ts";
import { exchangeParticipant } from "./modules/exchange/index.ts";
import { sessionsParticipant } from "./modules/game-sessions/index.ts";
import { savedGamesParticipant } from "./modules/game-storage/index.ts";
import type { AccountParticipant } from "./modules/identity/index.ts";
import { leaderboardsParticipant } from "./modules/leaderboards/index.ts";
import { loyaltyParticipant } from "./modules/loyalty/index.ts";
import { createProfileParticipant } from "./modules/player-profile/index.ts";
import { progressionParticipant } from "./modules/progression/index.ts";
import { seasonsParticipant } from "./modules/seasons/index.ts";
import { DEFAULT_ITEMS, itemsById, shopParticipant } from "./modules/shop/index.ts";
import { tournamentsParticipant } from "./modules/tournaments/index.ts";

interface ParticipantOptions {
  readonly wallet: AccountParticipant;
  readonly clock: () => Date;
}

/**
 * The modules with data of players, in the order of their locks. What is not in this list is missing in exports and survives a
 * deletion. A test compares it with all tables of the platform.
 */
export function createAccountParticipants({
  wallet,
  clock,
}: ParticipantOptions): readonly AccountParticipant[] {
  return [
    wallet,
    sessionsParticipant,
    createProfileParticipant({ items: { defaults: DEFAULT_ITEMS, byId: itemsById } }),
    shopParticipant,
    exchangeParticipant,
    rewardsParticipant,
    loyaltyParticipant,
    progressionParticipant,
    tournamentsParticipant,
    savedGamesParticipant,
    leaderboardsParticipant,
    achievementsParticipant,
    questsParticipant,
    createAuditParticipant(clock),
    seasonsParticipant,
  ];
}
