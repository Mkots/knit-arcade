import { createFileRoute } from "@tanstack/react-router";

import { readWebConfig } from "../../config.server.ts";
import { forward, readClientAddress } from "../../features/gateway/forward.server.ts";

/** Everything that a page asks of the Platform API goes through here. */
export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      ANY: ({ request }) => forward(request, readClientAddress(request), readWebConfig()),
    },
  },
});
