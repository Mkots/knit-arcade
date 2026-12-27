import { serve } from "@hono/node-server";

import { createBaseApp } from "./app.ts";
import {
  type AdministrationOptions,
  createAdministrationRoutes,
} from "./modules/administration/index.ts";

interface InternalOptions extends AdministrationOptions {
  readonly reportError: (error: unknown, requestId: string) => void;
}

interface InternalServerOptions extends InternalOptions {
  readonly host: string;
  readonly port: number;
}

interface InternalServer {
  /** Waits for the requests in progress. */
  readonly stop: () => Promise<unknown>;
}

/** Everything below `/internal/v1`. Each group of routes brings its own proof of who is asking. */
export function createInternalApp({
  reportError,
  ...administration
}: InternalOptions): ReturnType<typeof createBaseApp> {
  const app = createBaseApp({ logger: administration.logger, reportError });
  app.route("/internal/v1", createAdministrationRoutes(administration));
  return app;
}

/**
 * Answers the other processes of the platform, on an address without a public route. The public listener does not know these
 * paths.
 */
export function startInternalServer({
  host,
  port: requested,
  ...options
}: InternalServerOptions): InternalServer {
  const { fetch } = createInternalApp(options);
  const server = serve({ fetch, hostname: host, port: requested }, ({ port }) => {
    options.logger.info({ port }, "listening internally");
  });
  return { stop: () => new Promise((resolve) => server.close(resolve)) };
}
