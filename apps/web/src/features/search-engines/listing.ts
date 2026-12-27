/** Which routes search engines may list, with the parameters that make another view of the same page. */
// [impl:lobby-content/fr-017#1]
const LISTED = new Map<string, readonly string[]>([
  ["/", []],
  ["/games/", ["category"]],
  // Only for a game on offer. Its loader hides a withdrawn one.
  ["/games/$gameId", []],
  ["/tournaments/", []],
  // The ranking of a game or of a season asked for by name is no page of its own for them.
  ["/rankings", ["game", "season"]],
  // Only as long as somebody can take part. Its loader hides an ended one.
  ["/tournaments/$tournamentId", []],
  ["/season", []],
  ["/pages/$slug", []],
]);

/** Whatever is not in the table is not listed, so a page that somebody forgets stays out. */
export function isListed(routeId: string, search: Readonly<Record<string, unknown>>): boolean {
  const views = LISTED.get(routeId);
  return views !== undefined && views.every((name) => search[name] === undefined);
}

/** The addresses of the listed pages that always exist. */
export const LISTED_PATHS: readonly string[] = [...LISTED.keys()]
  .filter((routeId) => !routeId.includes("$"))
  .map((routeId) => (routeId === "/" ? routeId : routeId.replace(/\/$/, "")));
