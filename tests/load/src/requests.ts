import { randomUUID } from "node:crypto";

import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import type { z } from "zod";

import { ANSWER_TIMEOUT_MS } from "./command-times.ts";
import type { Measure } from "./limits.ts";
import type { Sample } from "./samples.ts";

/** What the rules may answer to somebody who plays as intended. Every other refusal is a failure. */
const REFUSALS: ReadonlySet<string> = new Set([
  "arena_full",
  "insufficient_balance",
  "rate_limited",
]);

interface Request<Value> {
  readonly path: string;
  readonly schema: z.ZodType<Value>;
  readonly cookie?: string;
  /** Sent as JSON, with a key of its own. Without it, the request only reads. */
  readonly body?: object;
}

type Timing = Pick<Sample, "at" | "ms">;
export type Answer<Value> = Timing &
  (
    | { readonly outcome: "answered"; readonly value: Value }
    | { readonly outcome: "refused" | "failed"; readonly code: string }
  );

export type Ask = <Value>(request: Request<Value>) => Promise<Answer<Value>>;

/** Asks the web application for data, as a page in a browser does. */
export function createAsk(web: string): Ask {
  return async ({ path, schema, cookie, body }) => {
    const at = performance.now();
    const finish = <Result extends object>(result: Result): Result & Timing =>
      Object.assign(result, { at, ms: performance.now() - at });
    const headers: Record<string, string> = cookie === undefined ? {} : { cookie };
    if (body !== undefined) {
      Object.assign(headers, {
        "content-type": "application/json",
        "idempotency-key": randomUUID(),
        origin: web,
      });
    }
    try {
      const answer = await fetch(new URL(`/api/v1${path}`, web), {
        headers,
        signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
        ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
      });
      const content: unknown = await answer.json();
      if (answer.ok) {
        const value = schema.safeParse(content);
        return value.success
          ? finish({ outcome: "answered" as const, value: value.data })
          : finish({ outcome: "failed" as const, code: "invalid_answer" });
      }
      const code =
        errorEnvelopeSchema.safeParse(content).data?.error.code ?? `http_${answer.status}`;
      return finish({ outcome: REFUSALS.has(code) ? "refused" : "failed", code } as const);
    } catch (error) {
      return finish({ outcome: "failed" as const, code: nameFailure(error) });
    }
  };
}

export function nameFailure(error: unknown): string {
  return error instanceof Error && error.name === "TimeoutError" ? "timeout" : "connection_lost";
}

export function toSample(measure: Measure, answer: Answer<unknown>): Sample {
  const { at, ms, outcome } = answer;
  return outcome === "answered"
    ? { measure, at, ms, outcome }
    : { measure, at, ms, outcome, code: answer.code };
}
