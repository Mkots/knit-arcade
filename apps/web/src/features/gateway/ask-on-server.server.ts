import { getRequest } from "@tanstack/react-start/server";
import type { z } from "zod";

import { readWebConfig } from "../../config.server.ts";
import { forward, readClientAddress } from "./forward.server.ts";
import { readSessionToken } from "./session-cookie.server.ts";

interface ServerQuestion<Schema extends z.ZodType> {
  readonly schema: Schema;
  /** How long the page may wait for the answer. */
  readonly timeoutMs?: number;
}

/** The platform answered, but not with a success. */
export class UnexpectedStatus extends Error {
  override readonly name = "UnexpectedStatus";
  readonly status: number;

  constructor(status: number) {
    super(`The platform answered ${status}`);
    this.status = status;
  }
}

/**
 * Asks the Platform API for the player of the page that is being rendered. A visitor without a session is a guest, about whom nobody has to
 * be asked. Rejects if the platform does not answer.
 */
export async function askForPlayer<Schema extends z.ZodType>(
  path: `/${string}`,
  question: ServerQuestion<Schema>,
): Promise<z.output<Schema> | undefined> {
  if (readSessionToken(getRequest().headers.get("cookie")) === undefined) return undefined;
  return askForVisitor(path, question);
}

/** The same for an answer that guests get as well, such as the items for sale. */
export async function askForVisitor<Schema extends z.ZodType>(
  path: `/${string}`,
  { schema, timeoutMs }: ServerQuestion<Schema>,
): Promise<z.output<Schema>> {
  const request = getRequest();
  const question = new Request(new URL(`/api/v1${path}`, request.url), {
    headers: { accept: "application/json", cookie: request.headers.get("cookie") ?? "" },
  });
  const response = await forward(question, readClientAddress(request), {
    ...readWebConfig(),
    ...(timeoutMs !== undefined && { timeoutMs }),
  });
  if (!response.ok) throw new UnexpectedStatus(response.status);
  return schema.parse(await response.json());
}
