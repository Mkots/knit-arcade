import {
  errorEnvelopeSchema,
  type SessionFailureReport,
  sessionFailureAnswerSchema,
  type SessionLeaseAnswer,
  sessionLeaseAnswerSchema,
  type SessionLeaseReport,
  type SessionReportErrorCode,
  sessionReportErrorCodeSchema,
  sessionResultAnswerSchema,
  type SessionResultReport,
  type SessionStartAnswer,
  sessionStartAnswerSchema,
} from "@knit-arcade/contracts";
import type { Logger } from "pino";
import type { z } from "zod";

import type { Clock } from "./clock.ts";

type Without<Report, Key extends string> = Report extends unknown ? Omit<Report, Key> : never;
export type Lease = Without<SessionLeaseReport, "instanceId">;
type Result = Without<SessionResultReport, "instanceId" | "resultId">;
export type FailureReason = SessionFailureReport["reason"];

type Answer<Content> =
  | { readonly status: "accepted"; readonly content: Content }
  /** For good. A repetition would get the same answer. */
  | { readonly status: "refused"; readonly code: SessionReportErrorCode }
  | { readonly status: "unanswered" };

/** The reports about paid sessions to the Platform API. */
export interface Reports {
  /** One attempt. The caller repeats it while somebody waits for it. */
  readonly start: (id: string, moduleVersion: string) => Promise<Answer<SessionStartAnswer>>;
  /** One attempt, because the next renewal replaces it. */
  readonly lease: (id: string, lease: Lease) => Promise<Answer<SessionLeaseAnswer>>;
  /** Repeats a result until it is answered or given up. `invalid` says that its content was refused. */
  readonly result: (id: string, result: Result) => Promise<"done" | "invalid">;
  /** Repeats a failure until it is answered or given up. */
  readonly failure: (id: string, reason: FailureReason) => Promise<void>;
  /** The server stops: tries everything that waits again at once, and for a few seconds only. */
  readonly hurry: () => void;
  /** Whether a result or a failure of this session waits for its answer. */
  readonly isWaiting: (id: string) => boolean;
  /** Resolves when no result and no failure waits any more. */
  readonly idle: () => Promise<unknown>;
}

interface ReportsOptions {
  /** The internal address of the Platform API. */
  readonly baseUrl: string;
  readonly credential: string;
  readonly instanceId: string;
  readonly fetch: typeof fetch;
  readonly clock: Clock;
  /** From 0 to 1, so that repetitions of many sessions do not arrive together. */
  readonly random: () => number;
  readonly newId: () => string;
  readonly logger: Logger;
}

const REQUEST_LIMIT_MS = 5000;
const GIVE_UP_AFTER_MS = 15 * 60_000;
const HURRIED_REQUEST_LIMIT_MS = 3000;
const HURRIED_FAILURES_MS = 8000;
const ALARM_INTERVAL_MS = 60_000;
const PAUSES_MS = [1000, 2000, 4000, 8000, 16_000];
const LONGEST_PAUSE_MS = 30_000;

/** The pause before a repetition, which all parts of the platform share, with up to 20 % of random delay. */
export function pauseBefore(repetition: number, random: () => number): number {
  return (PAUSES_MS[repetition] ?? LONGEST_PAUSE_MS) * (1 + 0.2 * random());
}

// [impl:game-server/fr-015#1]
export function createReports(options: ReportsOptions): Reports {
  const { clock, random, newId, instanceId, logger } = options;
  const post = createPost(options);
  const waiting = new Map<Promise<unknown>, string>();
  const sleepers = new Set<() => void>();
  let hurriedAt: number | undefined;

  function sleep(delayMs: number): Promise<void> {
    return new Promise((resolve) => {
      const wake = (): void => {
        sleepers.delete(wake);
        cancel();
        resolve();
      };
      const cancel = clock.schedule(wake, delayMs);
      sleepers.add(wake);
    });
  }

  /** Whether another attempt, which would begin after this pause, is too late. */
  function isOver(kind: "result" | "failure", startedAt: number, triedAt: number, pause: number) {
    const next = clock.now() + pause;
    if (hurriedAt === undefined) return next > startedAt + GIVE_UP_AFTER_MS;
    if (kind === "result") return triedAt >= hurriedAt;
    return next > hurriedAt + HURRIED_FAILURES_MS;
  }

  async function repeat(kind: "result" | "failure", id: string, body: object) {
    const startedAt = clock.now();
    for (let repetition = 0; ; repetition += 1) {
      const triedAt = clock.now();
      const limitMs = hurriedAt === undefined ? REQUEST_LIMIT_MS : HURRIED_REQUEST_LIMIT_MS;
      const schema: z.ZodType<{ readonly state: string }> =
        kind === "result" ? sessionResultAnswerSchema : sessionFailureAnswerSchema;
      // Each attempt has to wait for the end of the one before.
      // oxlint-disable-next-line no-await-in-loop
      const answer = await post(`${id}/${kind}`, body, schema, limitMs);
      if (answer.status !== "unanswered") return answer;
      const pause = pauseBefore(repetition, random);
      if (isOver(kind, startedAt, triedAt, pause)) {
        logger.error({ sessionId: id, kind }, "report given up");
        return answer;
      }
      // oxlint-disable-next-line no-await-in-loop
      if (hurriedAt === undefined || triedAt >= hurriedAt) await sleep(pause);
    }
  }

  function track<Outcome>(id: string, delivery: Promise<Outcome>): Promise<Outcome> {
    waiting.set(delivery, id);
    return delivery.finally(() => waiting.delete(delivery));
  }

  async function deliverResult(id: string, result: Result): Promise<"done" | "invalid"> {
    const report: SessionResultReport = { instanceId, resultId: newId(), ...result };
    const answer = await repeat("result", id, report);
    if (answer.status !== "refused") return "done";
    const { code } = answer;
    const isInvalid = code === "invalid_result" || code === "invalid_request";
    const isAlarm = isInvalid || code === "idempotency_conflict" || code === "invalid_credential";
    logger[isAlarm ? "error" : "warn"]({ sessionId: id, code }, "result refused");
    return isInvalid ? "invalid" : "done";
  }

  async function deliverFailure(id: string, reason: FailureReason): Promise<void> {
    const report: SessionFailureReport = { instanceId, reason };
    const answer = await repeat("failure", id, report);
    // The session ended before in another way, which is as good for the player.
    if (answer.status !== "refused" || answer.code === "session_closed") return;
    logger.warn({ sessionId: id, code: answer.code }, "failure refused");
  }

  return {
    start: (id, moduleVersion) =>
      post(
        `${id}/start`,
        { instanceId, moduleVersion },
        sessionStartAnswerSchema,
        REQUEST_LIMIT_MS,
      ),
    lease: (id, lease) =>
      post(`${id}/lease`, { instanceId, ...lease }, sessionLeaseAnswerSchema, REQUEST_LIMIT_MS),
    result: (id, result) => track(id, deliverResult(id, result)),
    failure: (id, reason) => track(id, deliverFailure(id, reason)),
    hurry: () => {
      hurriedAt ??= clock.now();
      for (const wake of sleepers) wake();
    },
    isWaiting: (id) => [...waiting.values()].includes(id),
    idle: () => Promise.all(waiting.keys()),
  };
}

type Post = <Content>(
  path: string,
  body: object,
  schema: z.ZodType<Content>,
  limitMs: number,
) => Promise<Answer<Content>>;

/** One request with its time limit. Without a valid answer, it can be repeated. */
function createPost(options: ReportsOptions): Post {
  const { baseUrl, credential, clock, logger } = options;
  let alarmedAt = Number.NEGATIVE_INFINITY;

  function refuse(code: SessionReportErrorCode): Answer<never> {
    if (code === "invalid_credential" && clock.now() - alarmedAt >= ALARM_INTERVAL_MS) {
      alarmedAt = clock.now();
      logger.error("the platform refuses the credential");
    }
    return { status: "refused", code };
  }

  return async (path, body, schema, limitMs) => {
    const limit = new AbortController();
    const cancel = clock.schedule(() => limit.abort(), limitMs);
    try {
      const response = await options.fetch(`${baseUrl}/internal/v1/game-sessions/${path}`, {
        method: "POST",
        headers: { authorization: `Bearer ${credential}`, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: limit.signal,
      });
      const answer: unknown = await response.json();
      if (response.ok) return { status: "accepted", content: schema.parse(answer) };
      if (response.status >= 500 || response.status === 429) return { status: "unanswered" };
      const { error } = errorEnvelopeSchema.parse(answer);
      return refuse(sessionReportErrorCodeSchema.parse(error.code));
    } catch {
      // No connection, no answer in time, or one that this version does not understand.
      return { status: "unanswered" };
    } finally {
      cancel();
    }
  };
}
