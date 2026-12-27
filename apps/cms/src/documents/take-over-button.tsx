"use client";

import { Button, useConfig, useListQuery } from "@payloadcms/ui";
import { useState } from "react";
import { z } from "zod";

const answerSchema = z.object({ takenOver: z.number() });

/** Brings documents that are in force and missing here into the CMS, such as those that the platform ships with. */
export function TakeOverButton({ collectionSlug }: { readonly collectionSlug: string }) {
  const { refineListData } = useListQuery();
  const { getEntityConfig } = useConfig();
  const [result, setResult] = useState<string>();
  const [isRunning, setIsRunning] = useState(false);

  const takeOver = async () => {
    setIsRunning(true);
    try {
      const response = await fetch(`/api/${collectionSlug}/take-over`, { method: "POST" });
      if (response.status === 403) {
        setResult("You may not edit these documents.");
        return;
      }
      if (!response.ok) throw new Error(`Answer ${response.status}`);
      const { takenOver } = answerSchema.parse(await response.json());
      setResult(takenOver === 0 ? "Nothing is missing here." : `Taken over: ${takenOver}`);
      await refineListData({});
    } catch {
      setResult("The platform does not answer. Try again later.");
    } finally {
      setIsRunning(false);
    }
  };

  if (getEntityConfig({ collectionSlug }) === null) return null;
  return (
    <div>
      <Button buttonStyle="secondary" disabled={isRunning} onClick={() => void takeOver()}>
        Take over what is in force and missing here
      </Button>
      <output>{result}</output>
    </div>
  );
}
