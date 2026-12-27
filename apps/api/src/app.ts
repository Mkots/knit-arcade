import type { ErrorEnvelope } from "@knit-arcade/contracts";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import type { Logger } from "pino";

import type { Probe } from "./modules/health/readiness.ts";
import { createHealthRoutes } from "./modules/health/routes.ts";

interface AppOptions {
  readonly logger: Logger;
  /** The only origin whose pages may read responses. */
  readonly webOrigin: string;
  readonly probes: Readonly<Record<string, Probe>>;
  readonly reportError: (error: unknown, requestId: string) => void;
}

interface AppEnvironment {
  Variables: { requestId: string };
}

export function createApp({
  logger,
  webOrigin,
  probes,
  reportError,
}: AppOptions): Hono<AppEnvironment> {
  const app = createBaseApp({ logger, reportError });
  app.use(secureHeaders({ crossOriginResourcePolicy: "cross-origin" }));
  app.use(cors({ origin: webOrigin, exposeHeaders: ["x-request-id"] }));

  app.route("/health", createHealthRoutes(probes));

  return app;
}

/** What the public and the internal listener have in common: identifiers, the log, and one form of errors. */
export function createBaseApp({
  logger,
  reportError,
}: Pick<AppOptions, "logger" | "reportError">): Hono<AppEnvironment> {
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

function failure(code: string, message: string, requestId: string): ErrorEnvelope {
  return { error: { code, message, requestId } };
}
