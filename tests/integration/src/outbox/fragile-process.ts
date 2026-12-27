import { createOutbox } from "@knit-arcade/api/outbox";
import { createDatabase } from "@knit-arcade/database";
import { pino } from "pino";
import { z } from "zod";

import { payloads, recordEffect } from "./effects.ts";

// A process of its own with an outbox whose consumer can end it, as running out of memory would.
const FATAL_SCORE = 666;

const { DATABASE_URL, NOW, ENDS } = z
  .object({
    DATABASE_URL: z.string(),
    NOW: z.coerce.date(),
    ENDS: z.enum(["before the commit", "after the commit", "never"]),
  })
  .parse(process.env);
const scoreSchema = z.object({ score: z.number() });

const outbox = createOutbox({
  database: createDatabase({ url: DATABASE_URL, onError: () => {} }),
  logger: pino(),
  now: () => NOW,
  payloads,
});
const end = () => process.kill(process.pid, "SIGKILL");

outbox.subscribe({
  name: "fragile",
  events: ["game_session.settled"],
  handle: async (transaction, event, accountId) => {
    await recordEffect(transaction, { consumer: "fragile", eventId: event.id, accountId });
    if (scoreSchema.parse(event.payload).score !== FATAL_SCORE || ENDS === "never")
      return undefined;
    if (ENDS === "after the commit") return () => Promise.resolve(end());
    end();
    // The signal arrives before anything else can happen.
    return new Promise(() => {});
  },
});
outbox.start();
