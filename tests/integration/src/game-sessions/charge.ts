import { randomBytes, randomUUID, randomUUIDv7 } from "node:crypto";

import type { GameSessionSettled } from "@knit-arcade/contracts";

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

/** A session with its result, as the table demands it. */
export function describeSettledRow(accountId: string, session: GameSessionSettled) {
  const at = new Date(session.chargedAt);
  return {
    ...describeCharge(accountId, at),
    id: session.gameSessionId,
    game_id: session.gameId,
    state: "settled",
    started_at: at,
    instance_id: randomUUID(),
    module_version: "1.0.0",
    lease_until: at,
    ended_at: new Date(session.settledAt),
    result_id: randomUUID(),
    result_digest: randomBytes(32),
    outcome: session.outcome,
    score: session.score,
    performance: session.performance,
    continues_applied: session.continuesApplied,
    duration_ms: session.durationMs,
    metrics: "{}",
    spend: session.spend,
    payout: session.payout,
    effects: "{}",
  };
}
