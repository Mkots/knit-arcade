import { type Reason, reasonSchema } from "@knit-arcade/contracts";
import type { Command } from "commander";
import { z } from "zod";

import type { Client } from "../client.ts";
import {
  addExamples,
  type Context,
  pageSchema,
  readId,
  readInstant,
  readPositive,
  readSeconds,
} from "../command.ts";
import type { Time } from "../environment.ts";
import { CliError, LostAnswer } from "../errors.ts";
import { toTable } from "../output.ts";
import { addDocumentCommand } from "./documents.ts";

const POLL_MS = 1000;
const REQUEST_SECONDS = 30;
const MOST_SHOWN = 100;

const publicationSchema = z.object({
  id: z.string(),
  state: z.enum([
    "scheduled",
    "waiting",
    "sending",
    "accepted",
    "refused",
    "outdated",
    "failed",
    "cancelled",
  ]),
  version: z.int(),
  operation: z.enum(["publish", "withdraw"]),
  reasons: z
    .array(reasonSchema)
    .nullish()
    .transform((reasons): Reason[] => reasons ?? []),
  currentVersion: z
    .int()
    .nullish()
    .transform((version) => version ?? null),
  dueAt: z.string(),
  answeredAt: z
    .string()
    .nullish()
    .transform((time) => time ?? null),
});
type Publication = z.infer<typeof publicationSchema>;

const scheduledSchema = z.object({ publications: z.array(z.string()).min(1), version: z.int() });

interface Sending {
  readonly version: number;
  readonly wait: number;
}

interface Schedule {
  readonly version: number;
  readonly publishAt?: string;
  readonly withdrawAt?: string;
}

// [impl:cms-cli/fr-010#1]
export function addPublicationCommands(doc: Command, context: Context, time: Time): void {
  const { connect, report } = context;

  for (const [operation, description, done] of [
    ["publish", "Show a version of a document to players, and wait for the result", "Players see"],
    ["withdraw", "Hide a document from players, and wait for the result", "Players no longer see"],
  ] as const)
    addExamples(
      addDocumentCommand(doc, operation, description)
        .requiredOption("--version <n>", "the latest version of the draft", readPositive)
        .option("--wait <seconds>", "how long to wait for the platform", readSeconds, 60),
      `knit-cms doc ${operation} banners 0198c1d2-7a5e-7c3b-9f10-2b6d4e8a1c35 --version 3`,
    ).action(async (kind: string, id: string, { version, wait }: Sending) => {
      const client = await connect();
      const sent = await client.change({
        path: `/${kind}/${id}/${operation}`,
        body: { version },
        schema: publicationSchema,
        look: `knit-cms doc status ${kind} ${id}`,
      });
      const publication = await waitForResult(client, time, sent, {
        seconds: wait,
        look: `knit-cms doc status ${kind} ${id}`,
      });
      refuseFailed(publication);
      report({
        value: publication,
        lines: [`${done} version ${publication.version} of ${kind} ${id}`],
      });
    });

  addExamples(
    addDocumentCommand(doc, "schedule", "Publish a version later, withdraw it later, or both")
      .requiredOption("--version <n>", "the latest version of the draft", readPositive)
      .option("--publish-at <time>", "when players see it, in ISO 8601 with a zone", readInstant)
      .option("--withdraw-at <time>", "when it is hidden, in ISO 8601 with a zone", readInstant),
    "knit-cms doc schedule banners 0198c1d2-7a5e-7c3b-9f10-2b6d4e8a1c35 --version 3 --publish-at 2027-01-31T18:00:00+01:00",
  ).action(async (kind: string, id: string, schedule: Schedule) => {
    const { version, publishAt, withdrawAt } = schedule;
    if (publishAt === undefined && withdrawAt === undefined)
      throw new CliError("invalid_input", "Give --publish-at, --withdraw-at, or both");
    const client = await connect();
    const look = `knit-cms doc status ${kind} ${id}`;
    const answer = await client.change({
      path: `/${kind}/${id}/schedule`,
      body: { version, publishAt, withdrawAt },
      schema: scheduledSchema,
      look,
    });
    await checkScheduled(client, answer.publications, look);
    report({
      value: answer,
      lines: answer.publications.map((publication) => `Scheduled as publication ${publication}`),
    });
  });

  addDocumentCommand(doc, "cancel", "Cancel a scheduled publication")
    .argument("<publication>", "its identifier, as `doc status` shows it", readId)
    .action(async (kind: string, id: string, publication: string) => {
      const client = await connect();
      const answer = await client.change({
        path: `/${kind}/${id}/cancel`,
        body: { publication },
        schema: z.object({ state: z.literal("cancelled") }),
        look: `knit-cms doc status ${kind} ${id}`,
      });
      report({ value: answer, lines: [`Cancelled publication ${publication}`] });
    });

  addDocumentCommand(
    doc,
    "status",
    `Show the publications of a document, the newest first, at most ${MOST_SHOWN}`,
  ).action(async (kind: string, id: string) => {
    const client = await connect();
    const publications = await readHistory(client, kind, id);
    report({ value: { publications }, lines: describeHistory(publications) });
  });
}

async function readHistory(client: Client, kind: string, id: string): Promise<Publication[]> {
  const { docs } = await client.read(
    `/publications?where[documentId][equals]=${id}&sort=-createdAt&depth=0&limit=${MOST_SHOWN}`,
    pageSchema(publicationSchema),
  );
  // An empty list would look like a document that was never published, although there is none.
  if (docs.length === 0) await client.read(`/${kind}/${id}/draft`, z.unknown());
  return docs;
}

function describeHistory(publications: readonly Publication[]): readonly string[] {
  if (publications.length === 0) return ["It was never published"];
  return toTable(
    ["PUBLICATION", "OPERATION", "VERSION", "STATE", "DUE", "REASONS"],
    publications.map(({ id, operation, version, state, dueAt, reasons }) => [
      id,
      operation,
      String(version),
      state,
      dueAt,
      reasons
        .map(({ field, message }) => (field === "" ? message : `${field}: ${message}`))
        .join("; "),
    ]),
  );
}

const isOpen = ({ state }: Publication) =>
  state === "scheduled" || state === "waiting" || state === "sending";

/** Asks until the platform has answered. The publication was sent, so a failure on the way leaves its result unknown. */
async function waitForResult(
  client: Client,
  time: Time,
  sent: Publication,
  { seconds, look }: { readonly seconds: number; readonly look: string },
): Promise<Publication> {
  const end = time.now() + seconds * 1000;
  let latest = sent;
  /* oxlint-disable eslint/no-await-in-loop -- each question comes after a pause */
  while (isOpen(latest)) {
    const left = end - time.now();
    if (left <= 0)
      throw new LostAnswer(
        `There is no result after ${seconds} seconds, and the CMS goes on trying. Look later: ${look}`,
        { publication: sent.id },
      );
    await time.pause(Math.min(left, POLL_MS));
    const limit = Math.min(REQUEST_SECONDS, Math.max(1, (end - time.now()) / 1000));
    latest = (await askAgain(client, sent.id, look, limit)) ?? latest;
  }
  /* oxlint-enable eslint/no-await-in-loop */
  return latest;
}

/** Nothing if the CMS cannot be reached at this moment. */
async function askAgain(
  client: Client,
  id: string,
  look: string,
  seconds?: number,
): Promise<Publication | undefined> {
  try {
    return await client.read(`/publications/${id}?depth=0`, publicationSchema, seconds);
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    if (error.code === "unavailable") return undefined;
    throw new LostAnswer(`The result cannot be read: ${error.message}. Look later: ${look}`, {
      publication: id,
    });
  }
}

/** The CMS answers with success, also if the document is not complete. Then the last publication is the refused one. */
async function checkScheduled(client: Client, ids: readonly string[], look: string) {
  const [last] = ids.slice(-1);
  if (last === undefined) return;
  const publication = await askAgain(client, last, look);
  if (publication === undefined)
    throw new LostAnswer(
      `${client.origin} cannot be reached any more, so it is not known whether the schedule was refused. Look later: ${look}`,
      { publication: last },
    );
  refuseFailed(publication);
}

function refuseFailed(publication: Publication): void {
  const { id, reasons } = publication;
  const message = describeFailed(publication);
  if (message !== undefined) throw new CliError("refused", message, { reasons, publication: id });
}

function describeFailed({ state, version, currentVersion }: Publication): string | undefined {
  switch (state) {
    case "refused":
      return `Version ${version} was refused`;
    case "outdated":
      return currentVersion === null
        ? `Version ${version} was replaced by a newer publication`
        : `Version ${version} is outdated, because version ${currentVersion} is in force`;
    case "failed":
      return `The platform did not answer to version ${version}`;
    case "cancelled":
      return `The publication of version ${version} was cancelled`;
    case "scheduled":
    case "waiting":
    case "sending":
    case "accepted":
      return undefined;
  }
}
