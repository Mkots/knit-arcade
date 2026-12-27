import type { GameSessionsOptions } from "@knit-arcade/api/game-sessions";

export const GAME_ID = "meteor-rush";

interface Limits {
  readonly maxScore: number;
  readonly minDurationSeconds: number;
}

/** Stands in for the catalog of games. */
export function createCatalog() {
  const versions = new Map<
    string,
    { minDurationSeconds: number; maxScore: number; version: number }
  >([[GAME_ID, { version: 3, maxScore: 100_000, minDurationSeconds: 5 }]]);
  const hidden = new Set<string>();
  const catalog: GameSessionsOptions["catalog"] = {
    requirePlayableGame: (_tx, gameId) => {
      const game = versions.get(gameId);
      return Promise.resolve(
        game === undefined || hidden.has(gameId)
          ? { status: "not_playable" }
          : { status: "playable", module: { id: gameId, major: 1 }, ...game },
      );
    },
    gameVersion: (_tx, gameId) => Promise.resolve({ manifest: { id: gameId } }),
    gameTitles: (_tx, ids) =>
      Promise.resolve(new Map(ids.map((id) => [id, { title: { en: `Game ${id}` } }]))),
  };
  let count = 0;
  const publish = ({
    gameId = `game-${(count += 1)}`,
    ...limits
  }: Partial<Limits> & { gameId?: string }) => {
    const version = (versions.get(gameId)?.version ?? 0) + 1;
    versions.set(gameId, { version, maxScore: 100_000, minDurationSeconds: 5, ...limits });
    return Promise.resolve(gameId);
  };
  return { ...catalog, hidden, publish };
}
