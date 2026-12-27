import { randomUUID, randomUUIDv7 } from "node:crypto";

/** The columns of a session that was just charged. */
export function describeCharge(accountId: string, chargedAt: Date) {
  return {
    id: randomUUIDv7(),
    account_id: accountId,
    start_key: randomUUID(),
    requested: JSON.stringify({ gameId: "meteor-rush", stake: 50, tournamentId: null }),
    game_id: "meteor-rush",
    definition_version: 3,
    module_id: "meteor-rush",
    module_major: 1,
    max_score: 100_000,
    min_duration_seconds: 5,
    stake: 50,
    state: "charged",
    charged_at: chargedAt,
  };
}
