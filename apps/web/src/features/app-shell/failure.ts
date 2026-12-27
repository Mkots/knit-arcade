import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import type { z } from "zod";

import { failureTexts } from "../../texts/errors.ts";
import { PlatformError } from "../gateway/ask-platform.ts";

/** No answer in time, or a server between here and the service that says it for it. */
const UNAVAILABLE = new Set([502, 503, 504]);

/** An answer of the backend that is not the content that was asked for. */
class RefusedError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly requestId: string | undefined;

  constructor(status: number, code: string | undefined, requestId: string | undefined) {
    super(`Answer ${status} with the code ${code ?? "none"}`);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/** Parses the content of an answer, or throws what `describeFailure` understands. */
export async function readAnswer<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  if (response.ok) return schema.parse(await response.json());
  const body: unknown = await response.json().catch(() => undefined);
  const error = errorEnvelopeSchema.safeParse(body).data?.error;
  const requestId = error?.requestId ?? response.headers.get("x-request-id") ?? undefined;
  throw new RefusedError(response.status, error?.code, requestId);
}

type KnownCode = keyof typeof failureTexts.en;

export type Failure =
  | { readonly kind: "unavailable" | "closed" | "failed"; readonly code: KnownCode }
  /** Not in the words of the arcade yet. The code is only for the error tracking. */
  | {
      readonly kind: "unknown";
      readonly code: string | undefined;
      readonly requestId: string | undefined;
    };

const UNREACHABLE: Failure = { kind: "unavailable", code: "unavailable" };

const isKnown = (code: string | undefined): code is KnownCode =>
  code !== undefined && Object.hasOwn(failureTexts.en, code);

/** Tells apart what a visitor can do something about. */
// [impl:app-shell/fr-013#1]
export function describeFailure(error: unknown): Failure {
  // `fetch` throws a `TypeError` without an answer, and a `DOMException` at the end of its time.
  if (error instanceof TypeError || error instanceof DOMException) return UNREACHABLE;
  if (!(error instanceof RefusedError || error instanceof PlatformError)) {
    return { kind: "unknown", code: undefined, requestId: undefined };
  }
  const { code, requestId } = error;
  if (code === "part_closed") return { kind: "closed", code };
  if (error instanceof RefusedError && UNAVAILABLE.has(error.status)) return UNREACHABLE;
  if (code === "unavailable") return UNREACHABLE;
  return isKnown(code) ? { kind: "failed", code } : { kind: "unknown", code, requestId };
}
