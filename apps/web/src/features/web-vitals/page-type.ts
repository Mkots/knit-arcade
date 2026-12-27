import type { VitalsMessage } from "@knit-arcade/contracts";

export type PageType = VitalsMessage["pageType"];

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

/** The type of the page at a path without a language, or nothing if there is no page that visitors can open. */
export function findPageType(path: string): PageType | undefined {
  const segments = split(path);
  const matches = (route: string): boolean => {
    const names = split(route);
    return (
      names.length === segments.length &&
      names.every((name, index) => name.startsWith("$") || name === segments[index])
    );
  };
  return PAGES.find(({ routes }) => routes.some(matches))?.type;
}

const split = (path: string): string[] => path.split("/").filter(Boolean);
