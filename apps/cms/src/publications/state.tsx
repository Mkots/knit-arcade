"use client";

import { Button, useDocumentInfo, useField } from "@payloadcms/ui";
import { useEffect, useState } from "react";
import { z } from "zod";

import { Frame } from "../panel/frame.tsx";
import { type Answer, post } from "../panel/post.ts";
import { showTime } from "../panel/time.tsx";
import { setFieldReasons } from "./field-reasons.tsx";
import { PreviewButton } from "./preview-button.tsx";
import { PublishButtons } from "./publish-button.tsx";
import { ScheduleForm } from "./schedule-form.tsx";

const PAUSE_MS = 1000;
/** A schedule can start at any time while the page is open. */
const LONG_PAUSE_MS = 15_000;

const publicationSchema = z.object({
  id: z.string(),
  version: z.number(),
  operation: z.enum(["publish", "withdraw"]),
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
  dueAt: z.string(),
  answeredAt: z.string().nullish(),
  currentVersion: z.number().nullish(),
  reasons: z.array(z.object({ field: z.string(), message: z.string() })).nullish(),
});
type Publication = z.infer<typeof publicationSchema>;

const listSchema = z.object({ docs: z.array(publicationSchema) });
const versionSchema = z.object({ version: z.number() });

/** Shows whether players see this document, and sends the saved version now or later. */
export function PublicationState() {
  const { id, collectionSlug, docConfig } = useDocumentInfo();
  const { value: version, setValue: setVersion } = useField<number>({ path: "version" });
  const { send, isSending, problem } = useSending(`/api/${collectionSlug}/${id}`, (latest) =>
    setVersion(latest, true),
  );
  const { history, hasFailed } = useHistory(id, isSending);
  const planned = history.filter(({ state }) => state === "scheduled");
  const latest = history.find(({ state }) => state !== "scheduled");
  useEffect(() => {
    setFieldReasons(latest?.state === "refused" ? (latest.reasons ?? []) : []);
    return setFieldReasons;
  }, [latest]);

  if (id === undefined) return <p>Save the document before you publish it.</p>;
  const inForce = history.find(({ state }) => state === "accepted");
  const canWithdraw = docConfig?.admin?.custom?.["withdrawable"] === true;
  return (
    <Frame>
      <section aria-label="Publication">
        <PublishButtons
          canWithdraw={canWithdraw}
          isBusy={isSending}
          onChoose={(operation) => void send(operation, { version })}
        />
        {docConfig?.admin?.custom?.["hasPreview"] === true && (
          <PreviewButton
            // The link shows the version from which it was made.
            key={version}
            address={`/api/${collectionSlug}/${id}/preview`}
            version={version}
          />
        )}
        <ScheduleForm
          canWithdraw={canWithdraw}
          isBusy={isSending}
          onSchedule={(times) => void send("schedule", { version, ...times })}
        />
        {problem !== undefined && <p role="alert">{problem}</p>}
        {hasFailed && <p role="alert">The state could not be read. It is tried again.</p>}
        <Outcome latest={latest} inForce={inForce} />
        <Planned
          publications={planned}
          isBusy={isSending}
          onCancel={(publication) => void send("cancel", { publication })}
        />
      </section>
    </Frame>
  );
}

/** Asks the CMS to do something with this document. A withdrawal raises its version, which the form has to know. */
function useSending(address: string, onVersion: (version: number) => void) {
  const [problem, setProblem] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  const send = async (action: string, content: object) => {
    setIsSending(true);
    setProblem(undefined);
    const answer: Answer = await post(`${address}/${action}`, content);
    if (answer.status === "failed") setProblem(answer.problem);
    else {
      const { data } = versionSchema.safeParse(answer.body);
      if (data !== undefined) onVersion(data.version);
    }
    setIsSending(false);
  };
  return { send, isSending, problem };
}

/** The latest publications of a document, read again and again, and more often while one of them has no result. */
function useHistory(id: number | string | undefined, isSending: boolean) {
  const [history, setHistory] = useState<readonly Publication[]>([]);
  const [hasFailed, setHasFailed] = useState(false);
  const isOpen =
    isSending ||
    hasFailed ||
    history.some(({ state }) => state === "waiting" || state === "sending");

  useEffect(() => {
    if (id === undefined) return undefined;
    const refresh = async () => {
      const publications = await readHistory(id);
      setHasFailed(publications === undefined);
      if (publications !== undefined) setHistory(publications);
    };
    const first = setTimeout(() => void refresh(), 0);
    const others = setInterval(() => void refresh(), isOpen ? PAUSE_MS : LONG_PAUSE_MS);
    return () => {
      clearTimeout(first);
      clearInterval(others);
    };
  }, [id, isOpen]);
  return { history, hasFailed };
}

async function readHistory(id: number | string): Promise<readonly Publication[] | undefined> {
  const search = new URLSearchParams({
    "where[documentId][equals]": String(id),
    sort: "-createdAt",
    depth: "0",
    limit: "20",
  });
  try {
    const response = await fetch(`/api/publications?${search}`);
    return response.ok ? listSchema.parse(await response.json()).docs : undefined;
  } catch {
    return undefined;
  }
}

/** What happened last, and what players see if this is something else. */
function Outcome({
  latest,
  inForce,
}: {
  readonly latest: Publication | undefined;
  readonly inForce: Publication | undefined;
}) {
  return (
    <>
      <output>{latest === undefined ? "Never published" : <Result publication={latest} />}</output>
      {inForce !== undefined && inForce !== latest && (
        <div>
          In force: <Result publication={inForce} />
        </div>
      )}
    </>
  );
}

function Planned({
  publications,
  isBusy,
  onCancel,
}: {
  readonly publications: readonly Publication[];
  readonly isBusy: boolean;
  readonly onCancel: (id: Publication["id"]) => void;
}) {
  if (publications.length === 0) return null;
  return (
    <ul aria-label="Scheduled">
      {publications.map((publication) => (
        <li key={publication.id}>
          <Result publication={publication} />
          <Button
            buttonStyle="secondary"
            disabled={isBusy}
            onClick={() => onCancel(publication.id)}
          >
            {`Cancel version ${publication.version}`}
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Result({ publication }: { readonly publication: Publication }) {
  const { version, answeredAt, dueAt, currentVersion, reasons } = publication;
  return (
    <>
      <span>
        Version {version}: {nameOf(publication)}, {showTime(answeredAt ?? dueAt)}
      </span>
      {typeof currentVersion === "number" && (
        <span> (the platform has version {currentVersion})</span>
      )}
      {(reasons ?? []).length > 0 && (
        <ul>
          {reasons?.map(({ field, message }) => (
            <li key={`${field} ${message}`}>{field === "" ? message : `${field}: ${message}`}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function nameOf({ state, operation }: Publication): string {
  if (operation === "publish") return state;
  return state === "accepted" ? "withdrawn" : `withdrawal ${state}`;
}
