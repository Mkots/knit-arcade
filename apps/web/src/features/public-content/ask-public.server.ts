import type { z } from "zod";

import { readWebConfig } from "../../config.server.ts";
import { createPublicCopy, type PublicAnswer } from "../../public-copy.server.ts";
import type { Language } from "../language/languages.ts";

/** No page waits longer than this for one of its sources. */
export const SOURCE_TIMEOUT_MS = 2000;

interface QuestionSettings {
  readonly headers?: Readonly<Record<string, string>>;
  /** For an answer that is a page of its own, and not one source of many. */
  readonly timeoutMs?: number;
}

/** Asks the backend for something that is the same for everybody. `undefined` means that nothing is at this address. */
export async function askPublic<Value>(
  address: string,
  schema: z.ZodType<Value>,
  { headers = {}, timeoutMs = SOURCE_TIMEOUT_MS }: QuestionSettings = {},
): Promise<Value | undefined> {
  const { apiInternalUrl, gatewayKey } = readWebConfig();
  const response = await fetch(new URL(`/v1${address}`, apiInternalUrl), {
    // Nothing about the visitor, because the answer is for everybody.
    headers: { accept: "application/json", ...headers, "x-gateway-key": gatewayKey },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`The platform answered ${response.status}`);
  return schema.parse(await response.json());
}

/** Keeps the answers of one kind for all visitors. */
export function keepAnswers<Value>(
  schema: z.ZodType<Value>,
  timeoutMs?: number,
): (address: string) => Promise<PublicAnswer<Value>> {
  return createPublicCopy({
    read: (address) => askPublic(address, schema, timeoutMs === undefined ? {} : { timeoutMs }),
    now: Date.now,
    onOutdated: (ageSeconds) => console.warn("public copy used", { ageSeconds }),
  });
}

export const describeLanguage = (language: Language) => new URLSearchParams({ locale: language });
