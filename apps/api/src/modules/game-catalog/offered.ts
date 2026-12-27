/** The states of an accepted definition. */
export type GameState = "published" | "hidden" | "retired";

/** Where games may come from, as the operator decided. */
export interface GameOrigins {
  readonly trusted: readonly string[];
  /** Never serves a game, also if it is in the list. */
  readonly platform: string;
}

export function isTrusted(entryUrl: string, origins: GameOrigins): boolean {
  const origin = URL.parse(entryUrl)?.origin;
  return origin !== undefined && origin !== origins.platform && origins.trusted.includes(origin);
}

/** The only place that decides whether visitors may find and start a game. */
// [impl:game-catalog/fr-003#1]
export function isOffered(state: string, entryUrl: string, origins: GameOrigins): boolean {
  return state === "published" && isTrusted(entryUrl, origins);
}
