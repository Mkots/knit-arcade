import type { GameList, Site } from "@knit-arcade/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPublicCopy } from "../../public-copy.server.ts";
import { buildSitemap, describeRules } from "./sitemap.ts";

const ORIGIN = "https://knit-arcade.example";
const CHANGED = "2027-01-10T09:00:00.000Z";
const picture = { url: "https://assets.example/wool.webp", width: 1200, height: 675, alt: null };

const createGame = (id: string): GameList["games"][number] => ({
  id,
  title: id,
  shortDescription: "Dodge the meteors.",
  categoryId: "arcade",
  cover: { landscape: picture, square: picture },
  updatedAt: CHANGED,
});

let now: number;
let isUp: boolean;
let games: GameList;
let site: Site;
let tournaments: string[];
let load: () => Promise<string | undefined>;

const answer = <Value>(value: Value): Promise<Value> =>
  isUp ? Promise.resolve(value) : Promise.reject(new Error("No answer"));

beforeEach(() => {
  now = 0;
  isUp = true;
  games = { games: [createGame("memory-grid"), createGame("meteor-rush")], categories: [] };
  site = {
    notice: null,
    contactAddress: null,
    shareImage: null,
    season: { id: "2027-01", name: null, theme: "classic", endsAt: "2027-02-01T00:00:00.000Z" },
    pages: [{ slug: "privacy", title: "Privacy", updatedAt: CHANGED }],
  };
  tournaments = ["01941f2e-7a10-7c3e-9b52-0f6f5f0c1a77"];
  const askForGames = createPublicCopy({ read: () => answer(games), now: () => now });
  const askForSite = createPublicCopy({ read: () => answer(site), now: () => now });
  const askForTournaments = createPublicCopy({ read: () => answer(tournaments), now: () => now });
  load = async () =>
    buildSitemap(ORIGIN, {
      games: await askForGames("/games"),
      site: await askForSite("/site"),
      tournaments: await askForTournaments("/tournaments"),
    });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const readAddresses = (sitemap: string | undefined) =>
  [...(sitemap ?? "").matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, address]) => address);

const ALWAYS = ["/", "/games", "/tournaments", "/rankings", "/season"].map((path) => ORIGIN + path);

// [test:lobby-content/fr-019#1]
describe("The site map has exactly the listed pages, and the rules for programs name it", () => {
  it("names each page with its last change, if it is known", async () => {
    const sitemap = await load();
    expect(readAddresses(sitemap)).toEqual([
      ...ALWAYS,
      `${ORIGIN}/games/memory-grid`,
      `${ORIGIN}/games/meteor-rush`,
      `${ORIGIN}/tournaments/01941f2e-7a10-7c3e-9b52-0f6f5f0c1a77`,
      `${ORIGIN}/pages/privacy`,
    ]);
    expect(sitemap).toContain(
      `<url><loc>${ORIGIN}/pages/privacy</loc><lastmod>${CHANGED}</lastmod></url>`,
    );
    expect(sitemap?.match(/<lastmod>/g)).toHaveLength(3);
  });

  it("loses what was hidden or withdrawn, and gets what was published", async () => {
    await load();
    games = { ...games, games: [createGame("meteor-rush")] };
    site = { ...site, pages: [{ slug: "help", title: "Help", updatedAt: CHANGED }] };
    // The tournament has ended.
    tournaments = [];
    now = 30_000;
    expect(readAddresses(await load())).toEqual([
      ...ALWAYS,
      `${ORIGIN}/games/meteor-rush`,
      `${ORIGIN}/pages/help`,
    ]);
  });

  it("is named by the rules, which only exclude the interface to the backend", () => {
    expect(describeRules(ORIGIN)).toBe(
      `User-agent: *\nDisallow: /api/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
    );
  });
});

// [test:lobby-content/fr-019-outage#1]
describe("The site map is read while the backend is down and nothing was kept", () => {
  it("is not there, and not empty", async () => {
    isUp = false;
    expect(await load()).toBeUndefined();
  });

  it("is not there if only a part of the pages is known", () => {
    const known = {
      games: { status: "current", value: games },
      site: { status: "current", value: site },
      tournaments: { status: "current", value: tournaments },
    } as const;
    const unknown = { status: "unavailable" } as const;
    expect(buildSitemap(ORIGIN, known)).toBeDefined();
    for (const part of ["games", "site", "tournaments"]) {
      expect(buildSitemap(ORIGIN, { ...known, [part]: unknown }), part).toBeUndefined();
    }
  });

  it("is the last one for an hour", async () => {
    const before = await load();
    isUp = false;
    now = 60 * 60_000;
    expect(await load()).toBe(before);
    now += 1;
    expect(await load()).toBeUndefined();
  });
});
