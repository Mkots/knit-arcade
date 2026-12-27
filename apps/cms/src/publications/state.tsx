"use client";

import { useDocumentInfo, useField, useForm, useFormFields } from "@payloadcms/ui";
import { useEffect, useState } from "react";
import { z } from "zod";

import { PublishButtons } from "./publish-button.tsx";

const PAUSE_MS = 1000;

const publicationSchema = z.object({
  id: z.string(),
  version: z.number(),
  operation: z.enum(["publish", "withdraw"]),
  state: z.enum(["waiting", "sending", "accepted", "refused", "outdated"]),
  dueAt: z.string(),
  answeredAt: z.string().nullish(),
  currentVersion: z.number().nullish(),
  reasons: z.array(z.object({ field: z.string(), message: z.string() })).nullish(),
});
type Publication = z.infer<typeof publicationSchema>;

const listSchema = z.object({ docs: z.array(publicationSchema) });
const errorSchema = z.object({ errors: z.array(z.object({ message: z.string() })).min(1) });

/** Shows whether players see this document, and sends the saved version. */
export function PublicationState() {
  const { id, collectionSlug, docConfig } = useDocumentInfo();
  const { value: version } = useField<number>({ path: "version" });
  const { send, isSending, problem } = usePublishing(`/api/${collectionSlug}/${id}`);
  const { history, hasFailed } = useHistory(id, isSending);
  const [latest] = history;
  useReasonsAtFields(latest);

  if (id === undefined) return <p>Save the document before you publish it.</p>;
  const inForce = history.find(({ state }) => state === "accepted");
  return (
    <section aria-label="Publication">
      <PublishButtons
        canWithdraw={docConfig?.admin?.custom?.["withdrawable"] === true}
        isBusy={isSending}
        onChoose={(operation) => void send(operation, version)}
      />
      {problem !== undefined && <p role="alert">{problem}</p>}
      {hasFailed && <p role="alert">The state could not be read. It is tried again.</p>}
      <output>{latest === undefined ? "Never published" : <Result publication={latest} />}</output>
      {inForce !== undefined && inForce !== latest && (
        <div>
          In force: <Result publication={inForce} />
        </div>
      )}
    </section>
  );
}

/** Asks the CMS to publish or withdraw. */
function usePublishing(address: string) {
  const [problem, setProblem] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  const send = async (operation: "publish" | "withdraw", version: number) => {
    setIsSending(true);
    setProblem(undefined);
    try {
      const response = await fetch(`${address}/${operation}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version }),
      });
      if (!response.ok) setProblem(readProblem(await response.json()));
    } catch {
      setProblem("The result is not known. Look at the state below.");
    } finally {
      setIsSending(false);
    }
  };
  return { send, isSending, problem };
}

function readProblem(answer: unknown): string {
  const [error] = errorSchema.safeParse(answer).data?.errors ?? [];
  return error?.message ?? "The document could not be published.";
}

/** The latest publications of a document, read again while one of them has no result. */
function useHistory(id: number | string | undefined, isSending: boolean) {
  const [history, setHistory] = useState<readonly Publication[]>([]);
  const [hasFailed, setHasFailed] = useState(false);
  const state = history[0]?.state;
  const isOpen = isSending || hasFailed || state === "waiting" || state === "sending";

  useEffect(() => {
    if (id === undefined) return undefined;
    const refresh = async () => {
      const publications = await readHistory(id);
      setHasFailed(publications === undefined);
      if (publications !== undefined) setHistory(publications);
    };
    const first = setTimeout(() => void refresh(), 0);
    const others = isOpen ? setInterval(() => void refresh(), PAUSE_MS) : undefined;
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

function Result({ publication }: { readonly publication: Publication }) {
  const { version, answeredAt, dueAt, currentVersion, reasons } = publication;
  const time = (answeredAt ?? dueAt).slice(0, 16).replace("T", " ");
  return (
    <>
      <span>
        Version {version}: {nameOf(publication)}, {time} UTC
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
  return state === "accepted" && operation === "withdraw" ? "withdrawn" : state;
}

/** Marks the fields that the platform named, so that nobody has to look for them. */
function useReasonsAtFields(latest: Publication | undefined): void {
  const { dispatchFields } = useForm();
  const names = useFormFields(([fields]) => Object.keys(fields).join("\n"));

  useEffect(() => {
    if (latest?.state !== "refused") return;
    const errors = (latest.reasons ?? []).flatMap(({ field, message }) => {
      const path = names.split("\n").find((name) => field === name || field.startsWith(`${name}.`));
      return path === undefined ? [] : [{ path, message }];
    });
    if (errors.length > 0) dispatchFields({ type: "ADD_SERVER_ERRORS", errors });
  }, [dispatchFields, latest, names]);
}
