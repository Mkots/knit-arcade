"use client";

import { Button, useDocumentInfo, useField } from "@payloadcms/ui";
import { useState } from "react";
import { z } from "zod";

const latestSchema = z.object({ version: z.number() });

/**
 * Shows the version that the form is based on, and sends it with each save. After a conflict the input stays in the
 * form, and the administrator looks at the other version before they decide to save on top of it.
 */
export function VersionField() {
  const { value, setValue, showError, errorMessage } = useField<number>({ path: "version" });
  const { id, collectionSlug } = useDocumentInfo();
  const [hasFailed, setHasFailed] = useState(false);

  const continueFromLatest = async () => {
    try {
      const response = await fetch(`/api/${collectionSlug}/${id}?depth=0`);
      if (!response.ok) throw new Error(`Answer ${response.status}`);
      setValue(latestSchema.parse(await response.json()).version);
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  };

  if (typeof value !== "number") return null;
  return (
    <div className="field-type">
      <p>Based on version {value}</p>
      {showError && (
        <div role="alert">
          <p>{errorMessage}</p>
          <p>
            <a href={`/admin/collections/${collectionSlug}/${id}`} target="_blank" rel="noreferrer">
              Open the latest version in a new tab
            </a>
          </p>
          <Button buttonStyle="secondary" onClick={() => void continueFromLatest()}>
            Keep my input and save it as the next version
          </Button>
          {hasFailed && <p>The latest version could not be read. Try again.</p>}
        </div>
      )}
    </div>
  );
}
