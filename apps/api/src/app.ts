import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import type { Logger } from "pino";

import { failure } from "./failure.ts";
import type { Probe } from "./modules/health/readiness.ts";
import { createHealthRoutes } from "./modules/health/routes.ts";

interface BaseOptions {
  readonly logger: Logger;
  readonly reportError: (error: unknown, requestId: string) => void;
}

interface AppOptions extends BaseOptions {
  /** The only origin whose pages may read responses. */
  readonly webOrigin: string;
  readonly probes: Readonly<Record<string, Probe>>;
}

interface AppEnvironment {
  Variables: { requestId: string };
}

export function createApp({ webOrigin, probes, ...base }: AppOptions): Hono<AppEnvironment> {
  const app = createBaseApp(base);
  app.use(secureHeaders({ crossOriginResourcePolicy: "cross-origin" }));
  app.use(cors({ origin: webOrigin, exposeHeaders: ["x-request-id"] }));

  app.route("/health", createHealthRoutes(probes));
  return app;
}

/** What both listeners share: an identifier and a line in the log for each request, and the envelope of failures. */
export function createBaseApp({ logger, reportError }: BaseOptions): Hono<AppEnvironment> {
  const app = new Hono<AppEnvironment>();

  app.use(async (context, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = performance.now();
    context.set("requestId", requestId);
    await next();
    context.header("x-request-id", requestId);
    logger.info(
      {
        requestId,
        method: context.req.method,
        path: context.req.path,
        status: context.res.status,
        durationMs: Math.round(performance.now() - startedAt),
      },
      "request",
    );
  });

  // [impl:engineering-foundation/fr-009#1]
  app.notFound((context) =>
    context.json(
      failure("not_found", "The requested resource does not exist", context.get("requestId")),
      404,
    ),
  );
  app.onError((error, context) => {
    const requestId = context.get("requestId");
    logger.error({ requestId, err: error }, "unexpected error");
    reportError(error, requestId);
    return context.json(failure("internal_error", "Something went wrong", requestId), 500);
  });

  return app;
}
