"use client";

import { Button, useDocumentInfo, useField, useModal } from "@payloadcms/ui";
import { useEffect, useState } from "react";
import { z } from "zod";

/** The name of the dialog in which Payload offers to load the page again. */
const STALE_DIALOG = "document-stale-data";

const latestSchema = z.object({ version: z.number() });

/**
 * Shows the version that the form is based on, and sends it with each save. After a conflict the input stays in the
 * form, and the administrator looks at the other version before they decide to save on top of it.
 */
export function VersionField() {
  const { value, setValue, showError, errorMessage } = useField<number>({ path: "version" });
  const { id, collectionSlug, isStale, setIsStale } = useDocumentInfo();
  const { closeModal } = useModal();
  const [isOutdated, setIsOutdated] = useState(false);
  const [settled, setSettled] = useState<string>();
  const [hasFailed, setHasFailed] = useState(false);

  // Payload would only offer to load the page again, and the input would be lost.
  useEffect(() => {
    if (!isStale) return undefined;
    const timer = setTimeout(() => {
      closeModal(STALE_DIALOG);
      setIsStale(false);
      setIsOutdated(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [closeModal, isStale, setIsStale]);

  const continueFromLatest = async () => {
    try {
      const response = await fetch(`/api/${collectionSlug}/${id}?depth=0`);
      if (!response.ok) throw new Error(`Answer ${response.status}`);
      setValue(latestSchema.parse(await response.json()).version);
      setSettled(errorMessage);
      setIsOutdated(false);
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  };

  if (typeof value !== "number") return null;
  const refusal = showError && errorMessage !== settled ? errorMessage : undefined;
  const notice = refusal ?? (isOutdated ? "Somebody saved a newer version meanwhile." : undefined);
  return (
    <div className="field-type">
      <p>Based on version {value}</p>
      {notice !== undefined && (
        <div role="alert">
          <p>{notice}</p>
          <p>
            <a href={`/admin/collections/${collectionSlug}/${id}`} target="_blank" rel="noreferrer">
              Open the latest version in a new tab
            </a>
          </p>
          <Button buttonStyle="secondary" onClick={() => void continueFromLatest()}>
            Keep my input for the next version
          </Button>
          {hasFailed && <p>The latest version could not be read. Try again.</p>}
        </div>
      )}
    </div>
  );
}
