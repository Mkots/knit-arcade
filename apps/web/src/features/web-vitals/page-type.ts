export type PageType = "lobby" | "game" | "tournament" | "editorial" | "play" | "player";

/** Budgets and measurements belong to a type of page, so every page that visitors can open needs one. */
export const PAGES: readonly { readonly type: PageType; readonly routes: readonly string[] }[] = [
  { type: "lobby", routes: ["/"] },
  { type: "game", routes: ["/games/", "/games/$gameId"] },
  { type: "tournament", routes: ["/tournaments/", "/tournaments/$tournamentId"] },
  { type: "editorial", routes: ["/pages/$slug"] },
  { type: "play", routes: ["/play/$gameId"] },
  {
    type: "player",
    routes: [
      "/account",
      "/confirm-email",
      "/loyalty",
      "/players/$nickname",
      "/profile",
      "/progress",
      "/rankings",
      "/register",
      "/reset-password",
      "/rewards",
      "/season",
      "/sessions/",
      "/sessions/$sessionId",
      "/settings",
      "/shop",
      "/sign-in",
      "/wallet",
    ],
  },
];

/** Routes that answer without a page, or that no visitor opens: the preview is for administrators, `/test` for tests. */
export const ROUTES_WITHOUT_TYPE: readonly string[] = [
  "/api/$",
  "/live",
  "/preview/$token",
  "/robots.txt",
  "/sitemap.xml",
  "/test/data",
  "/test/parts",
];
