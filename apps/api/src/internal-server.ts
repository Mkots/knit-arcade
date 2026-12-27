import { serve } from "@hono/node-server";
import type { Hono } from "hono";

import { createBaseApp } from "./app.ts";
import type { ApiEnvironment } from "./environment.ts";
import {
  type AdministrationOptions,
  createAdministrationRoutes,
} from "./modules/administration/index.ts";

interface InternalOptions extends AdministrationOptions {
  readonly reportError: (error: unknown, requestId: string) => void;
  /** For the reports of the Game Server about paid sessions. A stand-in for the CMS does without them. */
  readonly reportRoutes?: Hono<ApiEnvironment>;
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
  reportRoutes,
  ...administration
}: InternalOptions): ReturnType<typeof createBaseApp> {
  const app = createBaseApp({ logger: administration.logger, reportError });
  if (reportRoutes !== undefined) app.route("/internal/v1", reportRoutes);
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
