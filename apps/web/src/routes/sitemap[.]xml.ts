import { createFileRoute } from "@tanstack/react-router";

import { readWebConfig } from "../config.server.ts";
import { MAX_SHARED_SECONDS, SHARED_SECONDS_HEADER } from "../features/caching/cache-policy.ts";
import { loadGames } from "../features/game-catalog/load-catalog.server.ts";
import { loadSite } from "../features/public-content/load-site.server.ts";
import { buildSitemap } from "../features/search-engines/sitemap.ts";
import { loadListedTournaments } from "../features/tournaments/read-tournaments.server.ts";
import { RETRY_SECONDS } from "../public-page.ts";

export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: { GET: answerWithSitemap } },
});

async function answerWithSitemap(): Promise<Response> {
  const [games, site, tournaments] = await Promise.all([
    loadGames("en"),
    loadSite("en"),
    loadListedTournaments(),
  ]);
  const sitemap = buildSitemap(readWebConfig().webOrigin, { games, site, tournaments });
  if (sitemap === undefined) {
    return new Response(null, { status: 503, headers: { "retry-after": String(RETRY_SECONDS) } });
  }
  const isCurrent = [games, site, tournaments].every(({ status }) => status === "current");
  return new Response(sitemap, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      [SHARED_SECONDS_HEADER]: String(isCurrent ? MAX_SHARED_SECONDS : 0),
    },
  });
}
