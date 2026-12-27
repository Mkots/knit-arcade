import { type VitalsMessage, vitalsMessageSchema } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Logger } from "pino";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal, unavailable } from "../../refusal.ts";
import { repeatHourly } from "../../repeat-hourly.ts";
import { readClientAddress } from "../../requests.ts";
import { OverdueError, withinTime } from "../../within-time.ts";
import { countValues } from "./count-values.ts";
import { deleteOldCounts } from "./delete-old.ts";
import { createMessageRate } from "./message-rate.ts";

const MAX_BODY_BYTES = 4096;
const TIMEOUT_MS = 2000;

interface WebVitalsOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** The measured visits of pages. No route here knows a player, and nothing about the sender is stored or logged. */
export function createWebVitals({ database, clock, logger }: WebVitalsOptions) {
  const rate = createMessageRate();
  let refused = 0;
  const refuse = (...reason: ConstructorParameters<typeof Refusal>): never => {
    refused += 1;
    throw new Refusal(...reason);
  };
  const refuseInvalid = (message: string) => refuse(400, "invalid_request", message);

  const readMessage = (text: string): VitalsMessage => {
    const message = vitalsMessageSchema.safeParse(parseJson(text));
    if (message.success) return message.data;
    const [issue] = message.error.issues;
    return refuseInvalid(`${issue?.path.join(".") || "The body"} is not valid`);
  };

  const routes = new Hono<ApiEnvironment>();
  routes.post(
    "/web-vitals",
    async (context, next) => {
      if (!rate.accept(readClientAddress(context))) {
        refuse(429, "rate_limited", "There were too many messages within a minute");
      }
      await next();
    },
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: () => refuseInvalid("The body has more than 4096 bytes"),
    }),
    async (context) => {
      const message = readMessage(await context.req.text());
      try {
        await withinTime(countValues(database, message, clock()), TIMEOUT_MS);
      } catch (error) {
        throw error instanceof OverdueError ? unavailable() : error;
      }
      return context.body(null, 204);
    },
  );

  return {
    routes,
    /** Deletes old counts now and then every hour, and logs how many messages were refused since the last time. */
    start: () =>
      repeatHourly(
        async () => {
          const deletedCounts = await deleteOldCounts(database, clock());
          const refusedMessages = refused;
          refused = 0;
          return { deletedCounts, refusedMessages };
        },
        { logger, done: "old visits removed", failed: "old visits not removed" },
      ),
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
