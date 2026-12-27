import { serve } from "@hono/node-server";
import type { Logger } from "pino";

import { createBaseApp } from "./app.ts";

interface InternalServerOptions {
  readonly host: string;
  readonly port: number;
  readonly logger: Logger;
  readonly reportError: (error: unknown, requestId: string) => void;
}

interface InternalServer {
  /** Waits for the requests in progress. */
  readonly stop: () => Promise<unknown>;
}

/**
 * Answers `/internal/v1` for the other processes of the platform, on an address without a public route. The public listener does
 * not know these paths. Each group of routes brings its own proof of who is asking.
 */
export function startInternalServer({
  host,
  port: requested,
  logger,
  reportError,
}: InternalServerOptions): InternalServer {
  const app = createBaseApp({ logger, reportError });
  const server = serve({ fetch: app.fetch, hostname: host, port: requested }, ({ port }) => {
    logger.info({ port }, "listening internally");
  });
  return { stop: () => new Promise((resolve) => server.close(resolve)) };
}
