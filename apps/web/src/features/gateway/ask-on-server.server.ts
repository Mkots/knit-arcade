import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import type { z } from "zod";

import { readWebConfig } from "../../config.server.ts";
import { forward, readClientAddress } from "./forward.server.ts";
import { readSessionToken } from "./session-cookie.server.ts";

interface ServerQuestion<Schema extends z.ZodType> {
  readonly schema: Schema;
  /** How long the page may wait for the answer. */
  readonly timeoutMs?: number;
}

/**
 * Asks the Platform API for the player of the page that is being rendered. A visitor without a session is a guest, about whom nobody has to
 * be asked. Rejects if the platform does not answer.
 */
export async function askForPlayer<Schema extends z.ZodType>(
  path: `/${string}`,
  { schema, timeoutMs }: ServerQuestion<Schema>,
): Promise<z.output<Schema> | undefined> {
  const request = getRequest();
  const cookie = request.headers.get("cookie");
  if (readSessionToken(cookie) === undefined) return undefined;
  // The page is about one person now.
  setResponseHeader("cache-control", "private, no-store");
  const question = new Request(new URL(`/api/v1${path}`, request.url), {
    headers: { accept: "application/json", cookie: cookie ?? "" },
  });
  const response = await forward(question, readClientAddress(request), {
    ...readWebConfig(),
    ...(timeoutMs !== undefined && { timeoutMs }),
  });
  if (!response.ok) throw new Error(`The platform answered ${response.status}`);
  return schema.parse(await response.json());
}
