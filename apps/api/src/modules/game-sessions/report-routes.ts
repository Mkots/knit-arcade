import { createHash, timingSafeEqual } from "node:crypto";

import {
  sessionFailureReportSchema,
  sessionLeaseReportSchema,
  type SessionReportErrorCode,
  sessionStartReportSchema,
} from "@knit-arcade/contracts";
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal, unavailable } from "../../refusal.ts";
import { isStoreFailure } from "../../store-failure.ts";
import { recordRefused, type ReportKind } from "./closed-reports.ts";
import type { Dependencies } from "./dependencies.ts";
import { reportFailure, reportLease, type ReportOutcome, reportStart } from "./reports.ts";
import { resultFormSchema } from "./result-limits.ts";
import { reportResult } from "./settle.ts";

const MAX_BODY_BYTES = 8 * 1024;

const REFUSALS = {
  invalid_request: [400, "The report does not have the form of the contract"],
  invalid_credential: [401, "The credential is not valid"],
  not_found: [404, "The session does not exist"],
  not_started: [409, "The session has not started"],
  wrong_instance: [409, "The session belongs to another instance"],
  session_closed: [409, "The session has already ended"],
  idempotency_conflict: [409, "The result was reported with other content"],
  invalid_result: [422, "The result breaks a rule"],
} as const satisfies Record<SessionReportErrorCode, readonly [number, string]>;

function refuse(code: SessionReportErrorCode): Refusal {
  const [status, message] = REFUSALS[code];
  return new Refusal(status, code, message);
}

/** What the Game Server reports about paid sessions. See specs/007-game-sessions/contracts/session-reports.md. */
export function createReportRoutes(dependencies: Dependencies): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();
  routes.use("/game-sessions/*", requireCredential(dependencies));
  routes.use(
    "/game-sessions/*",
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: () => {
        throw refuse("invalid_request");
      },
    }),
  );

  const answer = <Report extends { readonly instanceId: string }>(
    kind: ReportKind,
    schema: z.ZodType<Report>,
    handle: (
      dependencies: Dependencies,
      id: string,
      report: Report,
    ) => Promise<ReportOutcome<object>>,
  ): void => {
    routes.post(`/game-sessions/:id/${kind}`, async (context) => {
      const id = z.uuid().safeParse(context.req.param("id"));
      if (!id.success) throw refuse("not_found");
      const body: unknown = await context.req.json().catch(() => undefined);
      const report = schema.safeParse(body);
      if (!report.success) throw refuse("invalid_request");
      const sessionId = id.data.toLowerCase();

      const outcome = await attempt(context, dependencies, async () => {
        const handled = await handle(dependencies, sessionId, report.data);
        if (handled.status === "refused" && handled.code !== "not_found") {
          const { code } = handled;
          const { instanceId } = report.data;
          // In a transaction of its own. If it fails, the report is repeated.
          await recordRefused(dependencies, {
            sessionId,
            kind,
            code,
            instanceId,
            body: report.data,
          });
        }
        return handled;
      });
      if (outcome.status === "refused") throw refuse(outcome.code);
      if (outcome.replayed === true) context.header("idempotent-replay", "true");
      return context.json(outcome.answer);
    });
  };
  answer("start", sessionStartReportSchema, reportStart);
  answer("lease", sessionLeaseReportSchema, reportLease);
  answer("result", resultFormSchema, reportResult);
  answer("failure", sessionFailureReportSchema, reportFailure);
  return routes;
}

/** Whatever went wrong, nothing was stored. So the Game Server has to repeat the report, and must not take it for refused. */
async function attempt<Outcome>(
  context: Context<ApiEnvironment>,
  { logger, reportError }: Dependencies,
  work: () => Promise<Outcome>,
): Promise<Outcome> {
  try {
    return await work();
  } catch (error) {
    const requestId = context.get("requestId");
    logger.error({ requestId, err: error }, "a report could not be processed");
    if (!isStoreFailure(error)) reportError(error, requestId);
    throw unavailable();
  }
}

const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

/** Compares digests, so that the time of the answer says nothing about the credential. */
function requireCredential({
  gameServerCredential,
  logger,
}: Dependencies): MiddlewareHandler<ApiEnvironment> {
  const expected = digest(`Bearer ${gameServerCredential}`);
  return async (context, next) => {
    if (!timingSafeEqual(digest(context.req.header("authorization") ?? ""), expected)) {
      logger.error("a report has a wrong credential");
      throw refuse("invalid_credential");
    }
    await next();
  };
}
