import { savedAnswerSchema } from "@knit-arcade/contracts";
import { refuse, type Refusal, type SavedGames, succeed } from "@knit-arcade/game-host";
import { savedDocumentSchema } from "@knit-arcade/game-protocol";
import { z } from "zod";

import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";

const conflictSchema = z.object({ current: savedDocumentSchema });

/** Loads and saves for the signed-in player. The gateway adds who that is. */
export function createSavedGames(): SavedGames {
  return {
    load: async (gameId) => {
      try {
        return succeed(await askPlatform(addressOf(gameId), { schema: savedDocumentSchema }));
      } catch (error) {
        return describeRefusal(error);
      }
    },
    save: async (gameId, { document, formatVersion, expectedRevision }) => {
      try {
        const saved = await askPlatform(addressOf(gameId), {
          method: "PUT",
          body: { document, formatVersion, expectedRevision },
          schema: savedAnswerSchema,
        });
        return succeed({ saved: true, ...saved });
      } catch (error) {
        if (error instanceof PlatformError && error.code === "storage_conflict") {
          const { current } = conflictSchema.parse(error.details);
          return succeed({ saved: false, code: "storage_conflict", current });
        }
        return describeRefusal(error);
      }
    },
  };
}

const addressOf = (gameId: string) => `/game-storage/${encodeURIComponent(gameId)}` as const;

/** The refusal of the platform with its code. Every code that a game does not know is `unavailable` for it. */
function describeRefusal(error: unknown): Refusal {
  // An answer that does not fit the contract is a mistake of ours. The page reports it and the game gets `unavailable`.
  if (!(error instanceof PlatformError)) throw error;
  const { code, retryAfterSeconds } = error;
  switch (code) {
    case "invalid_request":
      return refuse("invalid_message", "The platform does not accept this document");
    case "rate_limited":
      return refuse(code, "Too many saves", (retryAfterSeconds ?? 1) * 1000);
    case "sign_in_required":
    case "not_found":
    case "storage_too_large":
    case "storage_format_outdated":
      return refuse(code, "The platform refused the saved game");
    default:
      return refuse("unavailable", "Saved games are not available at the moment");
  }
}
