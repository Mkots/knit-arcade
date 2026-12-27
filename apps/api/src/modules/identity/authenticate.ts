import type { Database } from "@knit-arcade/database";
import type { MiddlewareHandler } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import { readSession } from "./sign-in-sessions.ts";

const BEARER = /^Bearer ([\w-]{43})$/;

/**
 * Gives each request its player. PostgreSQL is asked each time, so an ended session counts from the next request on. A proof that is
 * not valid makes the request that of a guest and is not mentioned in the answer, because a newer one may be in the browser.
 */
export function authenticate(
  database: Database,
  clock: () => Date,
): MiddlewareHandler<ApiEnvironment> {
  return async (context, next) => {
    const [, token] = BEARER.exec(context.req.header("authorization") ?? "") ?? [];
    const player = token === undefined ? undefined : await readSession(database, token, clock());
    context.set("player", player);
    await next();
  };
}
