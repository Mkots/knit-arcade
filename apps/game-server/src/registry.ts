import type { AnyGameModule } from "@knit-arcade/game-module";

/** The modules by the identifier of their game. Each worker loads only its own one. */
export type GameRegistry = Readonly<
  Record<string, () => Promise<{ readonly default: AnyGameModule }>>
>;

/** The games of the arcade, one line for each: `"<id>": () => import("@knit-arcade/<id>-server")`. */
// [impl:game-server/fr-001#1]
export const games: GameRegistry = {
  "meteor-rush": () => import("@knit-arcade/meteor-rush-server"),
  // The demo alone and the platform get the rules from here, so they are the same.
  // [impl:memory-grid/fr-019#1]
  "memory-grid": () => import("@knit-arcade/memory-grid-server"),
  "dungeon-run": () => import("@knit-arcade/dungeon-run-server"),
};
