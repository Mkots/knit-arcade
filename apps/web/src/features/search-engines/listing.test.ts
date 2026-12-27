import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { isListed, LISTED_PATHS } from "./listing.ts";

/** The table of the specification. Every other route has to stay out. */
const LISTED = [
  "/",
  "/games/",
  "/games/$gameId",
  "/pages/$slug",
  "/rankings",
  "/season",
  "/tournaments/",
  "/tournaments/$tournamentId",
];

/** The identifiers of all routes, as the router generated them from the files. */
async function readRoutes(): Promise<string[]> {
  const generated = await readFile(new URL("../../routeTree.gen.ts", import.meta.url), "utf8");
  const [, list = ""] = /interface FileRoutesById \{([^}]*)\}/.exec(generated) ?? [];
  return [...list.matchAll(/^ {2}'([^']+)'/gm)].map(([, id = ""]) => id);
}

// [test:lobby-content/fr-017#1]
describe("Each route says what the table of the specification says about its listing", () => {
  it("lists these pages and no others", async () => {
    const routes = await readRoutes();
    expect(routes).toEqual(expect.arrayContaining(["/account", "/play/$gameId", "/wallet"]));
    expect(routes.filter((id) => isListed(id, {})).toSorted()).toEqual(LISTED);
  });

  it("lists nothing that is not a page, or that nobody knows", () => {
    for (const id of ["__root__", "/preview/$token", "/sitemap.xml", "/players/$name", "/live"]) {
      expect(isListed(id, {})).toBe(false);
    }
  });

  it("leaves out another view of a listed page, and ignores what is no view", () => {
    expect(isListed("/games/", { category: "arcade" })).toBe(false);
    expect(isListed("/games/", { category: undefined, utm_source: "friend" })).toBe(true);
    expect(isListed("/rankings", { game: "yarn-chase" })).toBe(false);
    expect(isListed("/rankings", { season: "2027-01" })).toBe(false);
    expect(isListed("/", { category: "arcade" })).toBe(true);
  });

  it("knows the addresses of those that always exist", () => {
    expect(LISTED_PATHS).toEqual(["/", "/games", "/tournaments", "/rankings", "/season"]);
  });
});
