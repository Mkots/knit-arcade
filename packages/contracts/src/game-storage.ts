import { z } from "zod";

// Saved games for the pages of the platform. See specs/017-game-storage/contracts/http-api.md.
// What a game saves and loads is in the package `game-protocol`, because a demo follows the same rules.

const instant = z.iso.datetime({ precision: 3 });

export const savedAnswerSchema = z.object({ revision: z.int().positive(), savedAt: instant });

/** Every document of a player, newest first. */
export const savedGameListSchema = z.object({
  savedGames: z.array(
    z.object({
      gameId: z.string(),
      title: z.string(),
      sizeBytes: z.int().positive(),
      savedAt: instant,
    }),
  ),
});

export type SavedAnswer = z.infer<typeof savedAnswerSchema>;
export type SavedGameList = z.infer<typeof savedGameListSchema>;
