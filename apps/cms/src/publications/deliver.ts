import { isDeepStrictEqual } from "node:util";

import {
  DEFINITION_KINDS,
  type DefinitionKindName,
  isDefinitionKind,
  type Reason,
} from "@knit-arcade/contracts";
import { sql } from "@payloadcms/db-postgres";
import type { Payload } from "payload";
import { z } from "zod";

import { readActor } from "../administrators/permissions.ts";
import { writeAuditEntry } from "../audit/collection.ts";
import { execute } from "../database.ts";
import type { PlatformClient, PublicationAnswer } from "../platform/client.ts";
import type { Actor } from "../platform/proof.ts";

/** What a publication needs from outside of the CMS. */
export interface Delivery {
  readonly platform: PlatformClient;
  readonly clock: () => Date;
}

/** Longer than one request may take, so nobody else sends the same publication meanwhile. */
const CLAIM_MS = 15_000;
const LONGEST_PAUSE_SECONDS = 30;
const MOST_AT_ONCE = 20;
const UNIQUE_VIOLATION = "23505";

const claimedSchema = z
  .array(
    z.object({
      id: z.uuid(),
      kind: z.custom<DefinitionKindName>(
        (value) => typeof value === "string" && isDefinitionKind(value),
      ),
      document_id: z.uuid(),
      version: z.coerce.number(),
      document: z.json(),
      administrator_id: z.uuid(),
      attempts: z.coerce.number(),
    }),
  )
  .max(1);
type Publication = z.infer<typeof claimedSchema>[number];

const idsSchema = z.array(z.object({ id: z.uuid() }));
const administratorSchema = z.object({ id: z.uuid(), name: z.string() });

interface Outcome {
  readonly state: "accepted" | "refused" | "outdated";
  readonly answeredAt: Date;
  readonly reasons?: readonly Reason[];
  readonly currentVersion?: number;
}

const FORBIDDEN: Reason = {
  field: "",
  code: "forbidden",
  message: "The administrator is not active or may not publish this kind any more",
};

/** Sends everything that is due, also what an earlier process left behind. */
export async function deliverDue(payload: Payload, delivery: Delivery): Promise<void> {
  const now = delivery.clock().toISOString();
  const rows = await execute(
    payload,
    sql`
      select id from cms.publications
      where state in ('waiting', 'sending') and due_at <= ${now} and next_attempt_at <= ${now}
      order by next_attempt_at limit ${MOST_AT_ONCE}`,
  );
  await Promise.all(
    idsSchema.parse(rows).map(async ({ id }) => {
      try {
        await deliver(payload, delivery, id);
      } catch (error) {
        // The others still go out, and this one is tried again after its claim.
        payload.logger.error({ err: error, publication: id }, "publication failed");
      }
    }),
  );
}

/**
 * Sends one publication and stores the answer. The state after a crash anywhere in between is "sending" or "waiting",
 * so it is sent again, and the platform answers a repetition like the first request.
 */
// [impl:content-management/fr-009#1]
export async function deliver(payload: Payload, delivery: Delivery, id: string): Promise<void> {
  const publication = await claim(payload, delivery, id);
  if (publication === undefined) return;

  const administrator = await payload.findByID({
    overrideAccess: true,
    collection: "administrators",
    id: publication.administrator_id,
    depth: 1,
  });
  const actor = readActor(administrator);
  const isAllowed =
    actor?.permissions.includes(DEFINITION_KINDS[publication.kind].publish) === true;

  // Once it was sent, it may be in force. So it is not refused before the platform was asked.
  if (!isAllowed && publication.attempts > 0) {
    const { id: administratorId, name } = administratorSchema.parse(administrator);
    await verify(payload, delivery, publication, {
      id: administratorId,
      name,
      permissions: [DEFINITION_KINDS[publication.kind].edit],
    });
    return;
  }
  if (!isAllowed) {
    await refuseUnsent(payload, delivery, publication, administratorSchema.parse(administrator));
    return;
  }
  if (!(await startAttempt(payload, publication))) return;

  const { kind, document_id: documentId, version, document } = publication;
  const answer = await delivery.platform.publish(
    { kind, id: documentId, version, document },
    actor,
  );
  await record(payload, delivery, publication, answer);
}

/** Only one caller gets a publication, and none while an older one of the same document has no answer. */
async function claim(
  payload: Payload,
  { clock }: Delivery,
  id: string,
): Promise<Publication | undefined> {
  const now = clock();
  const rows = await execute(
    payload,
    sql`
      update cms.publications publication
      set next_attempt_at = ${new Date(now.getTime() + CLAIM_MS).toISOString()}
      where id = ${id} and state in ('waiting', 'sending')
        and due_at <= ${now.toISOString()} and next_attempt_at <= ${now.toISOString()}
        and not exists (
          select from cms.publications other
          where other.kind = publication.kind and other.document_id = publication.document_id
            and other.state = 'sending' and other.id <> publication.id)
      returning id, kind, document_id, version, document, administrator_id, attempts`,
  );
  return claimedSchema.parse(rows)[0];
}

/** Notes before the request that it may arrive. False if a newer publication replaced this one, or one is being sent. */
async function startAttempt(payload: Payload, { id, attempts }: Publication): Promise<boolean> {
  try {
    const rows = await execute(
      payload,
      sql`
        update cms.publications set state = 'sending', attempts = attempts + 1
        where id = ${id} and attempts = ${attempts} and state in ('waiting', 'sending')
        returning id`,
    );
    return rows.length === 1;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  const cause = error instanceof Error && error.cause !== undefined ? error.cause : error;
  return z.object({ code: z.literal(UNIQUE_VIOLATION) }).safeParse(cause).success;
}

async function record(
  payload: Payload,
  delivery: Delivery,
  publication: Publication,
  answer: PublicationAnswer,
): Promise<void> {
  const answeredAt = delivery.clock();
  const { id, kind, version } = publication;
  payload.logger.info(
    { publication: id, kind, version, result: answer.status },
    "publication sent",
  );

  switch (answer.status) {
    case "accepted":
      await finish(payload, id, { state: "accepted", answeredAt: new Date(answer.acceptedAt) });
      return;
    case "refused":
      if (answer.code !== "definition_refused" && answer.code !== "forbidden")
        payload.logger.error({ publication: id, code: answer.code }, "publication not understood");
      await finish(payload, id, { state: "refused", answeredAt, reasons: answer.reasons });
      return;
    case "conflict":
      await finish(payload, id, readConflict(payload, publication, answer, answeredAt));
      return;
    case "unknown":
      payload.logger.warn({ publication: id, cause: answer.cause }, "publication without answer");
      await postpone(payload, delivery, publication);
      return;
  }
}

/** Another content under the same number only comes from a defect or a restored backup. The next save gets a higher one. */
function readConflict(
  payload: Payload,
  { id }: Publication,
  { code, currentVersion }: Extract<PublicationAnswer, { status: "conflict" }>,
  answeredAt: Date,
): Outcome {
  if (code === "version_outdated") return { state: "outdated", answeredAt, currentVersion };
  payload.logger.error({ publication: id, code, currentVersion }, "publication in conflict");
  const message = `The platform has version ${currentVersion} with another content. Save the document again and publish it.`;
  return {
    state: "refused",
    answeredAt,
    currentVersion,
    reasons: [{ field: "", code, message }],
  };
}

/** Finds out whether a version that was sent without an answer is in force, for a person who may not send it again. */
async function verify(
  payload: Payload,
  delivery: Delivery,
  publication: Publication,
  actor: Actor,
): Promise<void> {
  const { id, kind, document_id: documentId, version, document } = publication;
  const inForce = await delivery.platform.readInForce(kind, { id: documentId }, actor);
  if (inForce === undefined) {
    await postpone(payload, delivery, publication);
    return;
  }
  const [entry] = inForce.entries;
  const isInForce =
    entry?.version === version && isDeepStrictEqual(entry.document, document ?? null);
  await finish(
    payload,
    id,
    isInForce
      ? { state: "accepted", answeredAt: new Date(entry.acceptedAt) }
      : { state: "refused", answeredAt: delivery.clock(), reasons: [FORBIDDEN] },
  );
}

async function refuseUnsent(
  payload: Payload,
  { clock }: Delivery,
  { id, kind, document_id: documentId }: Publication,
  administrator: { readonly id: string; readonly name: string },
): Promise<void> {
  const answeredAt = clock();
  await finish(payload, id, { state: "refused", answeredAt, reasons: [FORBIDDEN] });
  await writeAuditEntry(
    { payload },
    {
      at: answeredAt,
      administrator,
      action: "publication.refuse",
      targetType: kind,
      targetId: documentId,
      result: FORBIDDEN.code,
    },
  );
}

async function finish(payload: Payload, id: string, outcome: Outcome): Promise<void> {
  const { state, answeredAt, reasons = [], currentVersion = null } = outcome;
  await execute(
    payload,
    sql`
      update cms.publications set state = ${state}, answered_at = ${answeredAt.toISOString()},
        reasons = ${JSON.stringify(reasons)}::jsonb, current_version = ${currentVersion}
      where id = ${id} and state in ('waiting', 'sending')`,
  );
}

/** After 1, 2, 4, 8, 16 and then every 30 seconds, with up to 20 % more, so that repetitions do not arrive together. */
async function postpone(
  payload: Payload,
  { clock }: Delivery,
  { id, attempts }: Publication,
): Promise<void> {
  const pause = Math.min(2 ** attempts, LONGEST_PAUSE_SECONDS) * (1 + Math.random() * 0.2);
  const next = new Date(clock().getTime() + pause * 1000).toISOString();
  await execute(
    payload,
    sql`update cms.publications set next_attempt_at = ${next} where id = ${id} and state = 'sending'`,
  );
}
