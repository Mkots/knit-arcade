import type { Context } from "hono";
import { z } from "zod";

import type { ApiEnvironment, Player } from "./environment.ts";
import { Refusal } from "./refusal.ts";

const keySchema = z.uuid();

export function requirePlayer(context: Context<ApiEnvironment>): Player {
  const player = context.get("player");
  if (player === undefined) {
    throw new Refusal(401, "sign_in_required", "The operation needs a player");
  }
  return player;
}

/** The key that a browser chose for one intent, and keeps for its repetitions. */
export function readIdempotencyKey(context: Context<ApiEnvironment>): string {
  const key = keySchema.safeParse(context.req.header("idempotency-key"));
  if (!key.success) {
    throw new Refusal(400, "invalid_request", "The header Idempotency-Key has to be a UUID");
  }
  return key.data.toLowerCase();
}
