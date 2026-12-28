/** The games whose real rules are played for beads. */
export const PAID_GAMES = ["memory-grid", "meteor-rush", "dungeon-run"] as const;

/** Every device has a game of its own in the catalog, so none of them changes the demo that others play. */
export const paidIdOf = (game: string, device: string): string => `paid-${game}-${device}`;
