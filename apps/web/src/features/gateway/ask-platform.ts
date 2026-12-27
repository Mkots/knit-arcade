import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import type { z } from "zod";

const TIMEOUT_MS = 10_000;

/** An answer that is no success, with its stable code. Without any answer, the code is `unavailable`. */
export class PlatformError extends Error {
  override readonly name = "PlatformError";
  readonly code: string;
  readonly details: Readonly<Record<string, unknown>> | undefined;
  readonly retryAfterSeconds: number | undefined;
  /** By which an operator finds the answer in the logs. */
  readonly requestId: string | undefined;

  constructor(
    code: string,
    details?: PlatformError["details"],
    retryAfterSeconds?: number,
    requestId?: string,
  ) {
    super(`The platform answered ${code}`);
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
    this.requestId = requestId;
  }
}

interface Question<Schema extends z.ZodType> {
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly body?: unknown;
  /** Stays the same for all repetitions of one intent. */
  readonly idempotencyKey?: string;
  /** What a success looks like. An empty answer is `undefined`. */
  readonly schema: Schema;
  readonly signal?: AbortSignal;
}

/** Asks the Platform API from the browser. The path starts below `/v1`. */
export async function askPlatform<Schema extends z.ZodType>(
  path: `/${string}`,
  { method = "GET", body, idempotencyKey, schema, signal }: Question<Schema>,
): Promise<z.output<Schema>> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      accept: "application/json",
      ...(body !== undefined && { "content-type": "application/json" }),
      ...(idempotencyKey !== undefined && { "idempotency-key": idempotencyKey }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
  }).catch(() => {
    throw new PlatformError("unavailable");
  });
  const content = parseJson(await response.text().catch(() => ""));
  if (response.ok) return schema.parse(content);

  const envelope = errorEnvelopeSchema.safeParse(content);
  // An answer of something between, such as the page of a proxy.
  if (!envelope.success) throw new PlatformError("unavailable");
  const retryAfter = response.headers.get("retry-after");
  throw new PlatformError(
    envelope.data.error.code,
    envelope.data.error.details,
    retryAfter === null ? undefined : Number(retryAfter),
    envelope.data.error.requestId,
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
