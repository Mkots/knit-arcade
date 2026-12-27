import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import type { z } from "zod";

const TIMEOUT_MS = 10_000;
/** The gateway gives up after 30 seconds, and its answer still has to arrive. */
const DOWNLOAD_TIMEOUT_MS = 35_000;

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

interface RequestSettings {
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly body?: unknown;
  /** Stays the same for all repetitions of one intent. */
  readonly idempotencyKey?: string;
  readonly signal?: AbortSignal;
}

interface Question<Schema extends z.ZodType> extends RequestSettings {
  /** What a success looks like. An empty answer is `undefined`. */
  readonly schema: Schema;
}

/** Asks the Platform API from the browser. The path starts below `/v1`. */
export async function askPlatform<Schema extends z.ZodType>(
  path: `/${string}`,
  { schema, ...settings }: Question<Schema>,
): Promise<z.output<Schema>> {
  const response = await request(path, settings, TIMEOUT_MS);
  return schema.parse(parseJson(await response.text().catch(() => "")));
}

interface Download {
  readonly name: string;
  readonly content: Blob;
}

/** Asks the Platform API for a file. It gets more time, because all modules work on it. */
export async function downloadFromPlatform(path: `/${string}`): Promise<Download> {
  const response = await request(path, { method: "POST" }, DOWNLOAD_TIMEOUT_MS);
  const [, name = "knit-arcade.json"] =
    /filename="([\w.-]+)"/.exec(response.headers.get("content-disposition") ?? "") ?? [];
  // A file that arrived in part is no file.
  const content = await response.blob().catch(() => {
    throw new PlatformError("unavailable");
  });
  return { name, content };
}

/** Returns a success, or throws a `PlatformError`. */
async function request(
  path: string,
  { method = "GET", body, idempotencyKey, signal }: RequestSettings,
  timeoutMs: number,
): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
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
  if (response.ok) return response;

  const envelope = errorEnvelopeSchema.safeParse(parseJson(await response.text().catch(() => "")));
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
