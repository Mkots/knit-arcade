import { setTimeout as wait } from "node:timers/promises";

import {
  DEFINITION_KINDS,
  type DefinitionKindName,
  definitionsInForceSchema,
  errorEnvelopeSchema,
  type JsonValue,
  publicationAcceptedSchema,
  type Reason,
  reasonSchema,
} from "@knit-arcade/contracts";
import { z } from "zod";

import { type Actor, type ProofKey, type SignedRequest, signProof } from "./proof.ts";

interface PublicationRequest {
  readonly kind: DefinitionKindName;
  readonly id: string;
  readonly version: number;
  /** `null` withdraws. */
  readonly document: JsonValue;
}

export type PublicationAnswer =
  | { readonly status: "accepted"; readonly acceptedAt: string }
  | { readonly status: "refused"; readonly code: string; readonly reasons: readonly Reason[] }
  /** The document has a higher version in force, or this one with other content. */
  | { readonly status: "conflict"; readonly code: string; readonly currentVersion: number }
  /** Nobody knows whether the version is in force. */
  | { readonly status: "unknown"; readonly cause: string };

/** Something that an administrator asks or commands. */
interface AdminRequest {
  readonly method: "GET" | "POST";
  /** Below `/internal/v1/admin`, with its query. */
  readonly path: string;
  readonly body?: string;
  /** Only for a command. It stays the same for every repetition. */
  readonly idempotencyKey?: string;
}

export type AdminAnswer =
  | { readonly status: "answered"; readonly httpStatus: number; readonly body: unknown }
  /** Nobody knows whether a command was carried out. */
  | { readonly status: "unknown" };

type DefinitionsInForce = z.infer<typeof definitionsInForceSchema>;

export interface PlatformClient {
  publish(request: PublicationRequest, actor: Actor): Promise<PublicationAnswer>;
  /** What is in force: one document, or the next page after an identifier. Undefined without an answer. */
  readInForce(
    kind: DefinitionKindName,
    query: { readonly id: string } | { readonly after: string | null },
    actor: Actor,
  ): Promise<DefinitionsInForce | undefined>;
  /** A page that shows a version of a draft. Each repetition creates another one, and nothing in force changes. */
  createPreview(request: PublicationRequest, actor: Actor): Promise<AdminAnswer>;
  /** Repeats what has no answer, with a new proof and the same key. */
  ask(request: AdminRequest, actor: Actor): Promise<AdminAnswer>;
}

interface ClientOptions {
  /** The internal listener of the Platform API. */
  readonly url: string;
  readonly key: ProofKey;
  readonly clock: () => Date;
}

const TIME_LIMIT_MS = 5000;
const NOT_ANSWERED = new Set([401, 429]);
const PAUSES_MS = [0, 1000, 2000, 4000];

const conflictSchema = z.object({ currentVersion: z.int() });
const refusalSchema = z.object({ reasons: z.array(reasonSchema) });

export function createPlatformClient({ url, key, clock }: ClientOptions): PlatformClient {
  const send = async (request: SignedRequest, actor: Actor) => {
    const response = await fetch(url + request.path, {
      method: request.method,
      headers: {
        authorization: `Bearer ${signProof(request, actor, key, clock())}`,
        "content-type": "application/json",
        ...(request.idempotencyKey === undefined
          ? {}
          : { "idempotency-key": request.idempotencyKey }),
      },
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
      ...(request.body === undefined ? {} : { body: request.body }),
    });
    const body: unknown = await response.json();
    return { status: response.status, body };
  };

  const repeat = async (request: SignedRequest, actor: Actor): Promise<AdminAnswer> => {
    /* oxlint-disable eslint/no-await-in-loop -- one attempt after the other */
    for (const pause of PAUSES_MS) {
      await wait(pause);
      try {
        const { status, body } = await send(request, actor);
        if (hasDecided(status)) return { status: "answered", httpStatus: status, body };
      } catch {
        // Without an answer, the next attempt has the same key.
      }
    }
    /* oxlint-enable eslint/no-await-in-loop */
    return { status: "unknown" };
  };

  return {
    async publish({ kind, id, version, document }, actor) {
      const path = `/internal/v1/${DEFINITION_KINDS[kind].path}/${kind}/${id}/versions/${version}`;
      try {
        const answer = await send(
          { method: "PUT", path, body: JSON.stringify({ document }) },
          actor,
        );
        return readAnswer(answer);
      } catch (error) {
        return { status: "unknown", cause: describe(error) };
      }
    },
    async readInForce(kind, query, actor) {
      const search = new URLSearchParams(
        Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== null),
      ).toString();
      const path = `/internal/v1/${DEFINITION_KINDS[kind].path}/${kind}${search === "" ? "" : `?${search}`}`;
      try {
        const answer = await send({ method: "GET", path }, actor);
        return answer.status === 200 ? definitionsInForceSchema.parse(answer.body) : undefined;
      } catch {
        return undefined;
      }
    },
    createPreview: ({ kind, id, version, document }, actor) =>
      repeat(
        {
          method: "POST",
          path: `/internal/v1/${DEFINITION_KINDS[kind].path}/${kind}/${id}/previews`,
          body: JSON.stringify({ version, document }),
        },
        actor,
      ),
    ask: (request, actor) =>
      repeat({ ...request, path: `/internal/v1/admin${request.path}` }, actor),
  };
}

/** Wrong keys or clocks are repaired by the operator, and then the same request is accepted. */
const hasDecided = (status: number) => status < 500 && !NOT_ANSWERED.has(status);

function readAnswer({
  status,
  body,
}: {
  readonly status: number;
  readonly body: unknown;
}): PublicationAnswer {
  if (status === 200)
    return { status: "accepted", acceptedAt: publicationAcceptedSchema.parse(body).acceptedAt };
  if (!hasDecided(status)) return { status: "unknown", cause: `answer ${status}` };

  const { code, message, details } = errorEnvelopeSchema.parse(body).error;
  if (status === 409) return { status: "conflict", code, ...conflictSchema.parse(details) };
  const refusal = refusalSchema.safeParse(details);
  return {
    status: "refused",
    code,
    reasons: refusal.success ? refusal.data.reasons : [{ field: "", code, message }],
  };
}

/** The name of an error of the network. Its text could contain an address. */
function describe(error: unknown): string {
  return error instanceof Error ? error.name : "unknown error";
}
