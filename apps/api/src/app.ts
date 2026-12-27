import { type Context, Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import type { Logger } from "pino";

import type { ApiEnvironment } from "./environment.ts";
import { failure } from "./failure.ts";
import { requireGatewayKey } from "./gateway-key.ts";
import type { Probes } from "./modules/health/readiness.ts";
import { createHealthRoutes } from "./modules/health/routes.ts";
import { Refusal, unavailable } from "./refusal.ts";
import { isStoreFailure } from "./store-failure.ts";

interface BaseOptions {
  readonly logger: Logger;
  readonly reportError: (error: unknown, requestId: string) => void;
}

interface AppOptions extends BaseOptions {
  /** The only origin whose pages may read responses. */
  readonly webOrigin: string;
  readonly probes: Probes;
  /** What only the web application may use, on behalf of a browser. */
  readonly platform: PlatformOptions;
}

interface PlatformOptions {
  readonly gatewayKeys: readonly string[];
  readonly authenticate: MiddlewareHandler<ApiEnvironment>;
  /** Routes below `/v1` that must not know who sends a request, so its sign-in session is not read. */
  readonly anonymousRoutes?: readonly Hono<ApiEnvironment>[];
  /** The routes of the modules, all of them below `/v1`. */
  readonly routes: readonly Hono<ApiEnvironment>[];
}

export function createApp({
  logger,
  webOrigin,
  probes,
  reportError,
  platform,
}: AppOptions): Hono<ApiEnvironment> {
  const app = createBaseApp({ logger, reportError });
  app.use(secureHeaders({ crossOriginResourcePolicy: "cross-origin" }));
  // Before everything that answers by itself, such as the next line.
  app.use("/v1/*", requireGatewayKey(platform.gatewayKeys));
  app.use(cors({ origin: webOrigin, exposeHeaders: ["x-request-id"] }));

  app.route("/health", createHealthRoutes(probes));

  app.use("/v1/*", async (context, next) => {
    context.header("cache-control", "private, no-store");
    await next();
  });
  for (const routes of platform.anonymousRoutes ?? []) app.route("/v1", routes);
  app.use("/v1/*", platform.authenticate);
  for (const routes of platform.routes) app.route("/v1", routes);

  return app;
}

/** What the public and the internal listener have in common: identifiers, the log, and one form of errors. */
export function createBaseApp({ logger, reportError }: BaseOptions): Hono<ApiEnvironment> {
  const app = new Hono<ApiEnvironment>();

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
    if (error instanceof Refusal) {
      if (error.logged !== undefined) {
        logger.info({ requestId, code: error.code, ...error.logged }, "operation refused");
      }
      return refuse(context, error);
    }
    logger.error({ requestId, err: error }, "unexpected error");
    // A store that is down is seen by the monitoring, and heals without a change of the code.
    if (isStoreFailure(error)) return refuse(context, unavailable());
    reportError(error, requestId);
    return context.json(failure("internal_error", "Something went wrong", requestId), 500);
  });

  return app;
}

function refuse(context: Context<ApiEnvironment>, refusal: Refusal): Response {
  const { status, code, message, details, retryAfterSeconds } = refusal;
  if (retryAfterSeconds !== undefined) context.header("retry-after", String(retryAfterSeconds));
  return context.json(failure(code, message, context.get("requestId"), details), status);
}
