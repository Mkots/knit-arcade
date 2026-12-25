import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { readWebConfig } from "./config.server.ts";

// An invalid configuration stops the server here, and not at the first request.
readWebConfig();

export default createServerEntry({ fetch: (request) => handler.fetch(request) });
