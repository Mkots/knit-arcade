import { createHash, timingSafeEqual } from "node:crypto";

import type { MiddlewareHandler } from "hono";

import type { ApiEnvironment } from "./environment.ts";

const digest = (text: string): Buffer => createHash("sha256").update(text).digest();

/** Lets only the web application in. For everybody else there is nothing at the address. */
export function requireGatewayKey(keys: readonly string[]): MiddlewareHandler<ApiEnvironment> {
  const accepted = keys.map(digest);
  return async (context, next) => {
    const given = digest(context.req.header("x-gateway-key") ?? "");
    // Compares with every key, so that the time says nothing about any of them.
    const matches = accepted.map((key) => timingSafeEqual(key, given));
    if (matches.includes(true)) return next();
    return context.notFound();
  };
}
