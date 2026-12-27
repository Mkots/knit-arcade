import { createFileRoute } from "@tanstack/react-router";

import { readWebConfig } from "../config.server.ts";
import { MAX_SHARED_SECONDS, SHARED_SECONDS_HEADER } from "../features/caching/cache-policy.ts";
import { describeRules } from "../features/search-engines/sitemap.ts";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(describeRules(readWebConfig().webOrigin), {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            [SHARED_SECONDS_HEADER]: String(MAX_SHARED_SECONDS),
          },
        }),
    },
  },
});
