import { errorEnvelopeSchema, type Reason, reasonSchema } from "@knit-arcade/contracts";
import { z } from "zod";

import type { AdminAnswer } from "./client.ts";

const reasonsSchema = z.object({ reasons: z.array(reasonSchema) });

/** Passes an answer on, and a refusal in the form that Payload uses for its own. */
export function respond(answer: AdminAnswer): Response {
  if (answer.status === "unknown") return refuse(503, "The platform does not answer");
  const { httpStatus, body } = answer;
  if (httpStatus < 300) return Response.json(body);
  const { message, details } = errorEnvelopeSchema.parse(body).error;
  const reasons = reasonsSchema.safeParse(details).data?.reasons ?? [];
  return refuse(httpStatus, describeReasons(reasons, message));
}

export function describeReasons(reasons: readonly Reason[], summary?: string): string {
  const texts = reasons.map(({ field, message }) =>
    field === "" ? message : `${field}: ${message}`,
  );
  return [...(summary === undefined ? [] : [summary]), ...texts].join(". ");
}

export function refuse(status: number, message: string): Response {
  return Response.json({ errors: [{ message }] }, { status });
}
