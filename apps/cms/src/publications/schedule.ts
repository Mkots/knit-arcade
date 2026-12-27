import { DEFINITION_KINDS, definitionVersionSchema } from "@knit-arcade/contracts";
import { sql } from "@payloadcms/db-postgres";
import { APIError, type Endpoint, type PayloadRequest } from "payload";
import { z } from "zod";

import { executeIn } from "../database.ts";
import type { DocumentKind } from "../documents/kind.ts";
import { inTransaction } from "../transaction.ts";
import type { Delivery } from "./deliver.ts";
import { auditPublication, enqueue, type Operation, readRequest, type Target } from "./publish.ts";

const instantSchema = z.iso.datetime().transform((value) => new Date(value));

const scheduleSchema = z
  .strictObject({
    version: definitionVersionSchema,
    publishAt: instantSchema.nullish(),
    withdrawAt: instantSchema.nullish(),
  })
  .transform(({ version, publishAt, withdrawAt }) => ({
    version,
    steps: [
      { operation: "publish" as const, dueAt: publishAt },
      { operation: "withdraw" as const, dueAt: withdrawAt },
    ].flatMap(({ operation, dueAt }) => (dueAt ? [{ operation, dueAt }] : [])),
  }));
const cancellationSchema = z.strictObject({ publication: z.uuid() });
const cancelledSchema = z
  .array(z.object({ version: z.coerce.number(), operation: z.string() }))
  .max(1);

interface Step {
  readonly operation: Operation;
  readonly dueAt: Date;
}

/**
 * `POST /<collection>/<id>/schedule` with the version that the form shows and the times of its start and its end, and `…/cancel`
 * with a publication that has not started. The loop of `deliverDue` sends what is due.
 */
// [impl:content-management/fr-011#1]
export function createScheduleEndpoints(kind: DocumentKind, delivery: Delivery): Endpoint[] {
  return [
    {
      path: "/:id/schedule",
      method: "post",
      handler: async (req) => {
        const { id, body, actor } = await readRequest(req, kind, delivery, {
          schema: scheduleSchema,
          refusal: "schedule.refuse",
        });
        const target = { actor, id, at: delivery.clock() };
        checkSteps(kind, body.steps, target.at);
        return Response.json(
          await inTransaction(req, async () => schedule(req, kind, { ...body, target }, delivery)),
        );
      },
    },
    {
      path: "/:id/cancel",
      method: "post",
      handler: async (req) => {
        const { id, body, actor } = await readRequest(req, kind, delivery, {
          schema: cancellationSchema,
          refusal: "schedule.refuse",
        });
        await inTransaction(req, async () =>
          cancel(req, kind, { actor, id, at: delivery.clock() }, body.publication),
        );
        return Response.json({ state: "cancelled" });
      },
    },
  ];
}

interface Schedule {
  readonly target: Target;
  readonly version: number;
  readonly steps: readonly Step[];
}

/** The withdrawal is a version of its own after the publication. A document that is not complete ends the schedule. */
async function schedule(
  req: PayloadRequest,
  kind: DocumentKind,
  { target, version: chosen, steps }: Schedule,
  delivery: Delivery,
) {
  const publications: string[] = [];
  let version = chosen;
  /* oxlint-disable eslint/no-await-in-loop -- one connection runs one statement after the other */
  for (const { operation, dueAt } of steps) {
    const added = await enqueue(req, kind, { id: target.id, version, operation, dueAt }, delivery);
    ({ version } = added);
    publications.push(added.publication);
    if (added.isRefused) break;
    await auditPublication(req, kind, target, {
      action: "schedule.create",
      result: "done",
      details: { version, operation, dueAt: dueAt.toISOString() },
    });
  }
  /* oxlint-enable eslint/no-await-in-loop */
  return { publications, version };
}

const refuse = (message: string) => new APIError(message, 400, null, true);

function checkSteps(kind: DocumentKind, steps: readonly Step[], now: Date): void {
  const [first, second] = steps;
  if (first === undefined) throw refuse("Choose a time");
  if (steps.some(({ dueAt }) => dueAt <= now)) throw refuse("The time has to be in the future");
  if (second !== undefined && second.dueAt <= first.dueAt)
    throw refuse("The end has to be after the start");
  const withdraws = steps.some(({ operation }) => operation === "withdraw");
  if (withdraws && !DEFINITION_KINDS[kind.kind].withdrawable)
    throw refuse("This document cannot be withdrawn");
}

/** Either this or the loop that sends it changes the state first, and the other one finds nothing to do. */
async function cancel(
  req: PayloadRequest,
  kind: DocumentKind,
  target: Target,
  publication: string,
): Promise<void> {
  const rows = await executeIn(
    req,
    sql`
      update cms.publications set state = 'cancelled', answered_at = ${target.at.toISOString()}
      where id = ${publication} and kind = ${kind.kind} and document_id = ${target.id} and state = 'scheduled'
      returning version, operation`,
  );
  const [cancelled] = cancelledSchema.parse(rows);
  if (cancelled === undefined)
    throw new APIError("This is not scheduled any more", 409, null, true);
  await auditPublication(req, kind, target, {
    action: "schedule.cancel",
    result: "done",
    details: cancelled,
  });
}
