import type { GameList, Site } from "@knit-arcade/contracts";

import type { PublicAnswer } from "../../public-copy.server.ts";
import { LISTED_PATHS } from "./listing.ts";

interface SitemapSources {
  readonly games: PublicAnswer<GameList>;
  readonly site: PublicAnswer<Site>;
  /** The identifiers of the scheduled and the running ones. */
  readonly tournaments: PublicAnswer<readonly string[]>;
}

interface Entry {
  readonly path: string;
  readonly updatedAt?: string;
}

/**
 * The addresses of all listed pages, or `undefined` if one of the sources is missing: a list without a part of the pages would say that
 * these are gone.
 */
// [impl:lobby-content/fr-019#1]
export function buildSitemap(
  origin: string,
  { games, site, tournaments }: SitemapSources,
): string | undefined {
  if (!hasValue(games) || !hasValue(site) || !hasValue(tournaments)) return undefined;
  const entries: Entry[] = [
    ...LISTED_PATHS.map((path) => ({ path })),
    ...games.value.games.map(({ id, updatedAt }) => ({ path: `/games/${id}`, updatedAt })),
    ...tournaments.value.map((id) => ({ path: `/tournaments/${id}` })),
    ...site.value.pages.map(({ slug, updatedAt }) => ({ path: `/pages/${slug}`, updatedAt })),
  ];
  // Identifiers and dates have no character that XML would read as its own.
  const urls = entries.map(({ path, updatedAt }) => {
    const change = updatedAt === undefined ? "" : `<lastmod>${updatedAt}</lastmod>`;
    return `<url><loc>${new URL(path, origin).href}</loc>${change}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
}

type Known<Value> = Extract<PublicAnswer<Value>, { readonly value: Value }>;

const hasValue = <Value>(answer: PublicAnswer<Value>): answer is Known<Value> =>
  answer.status === "current" || answer.status === "outdated";

/** Pages that nobody may list are not blocked, because a program has to read a page to learn that. */
export const describeRules = (origin: string): string => `User-agent: *
Disallow: /api/

Sitemap: ${new URL("/sitemap.xml", origin).href}
`;
