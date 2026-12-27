"use client";

import { previewCreatedSchema } from "@knit-arcade/contracts";
import { Button, useFormModified } from "@payloadcms/ui";
import { useState } from "react";

import { type Answer, post } from "../panel/post.ts";
import { showTime } from "../panel/time.tsx";

interface PreviewButtonProps {
  readonly address: string;
  readonly version: number;
}

/** Asks for a page that shows the saved version as visitors would see it. Whoever has its link can open it. */
export function PreviewButton({ address, version }: PreviewButtonProps) {
  const isModified = useFormModified();
  const [isBusy, setIsBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer>();

  const create = async () => {
    setIsBusy(true);
    setAnswer(await post(address, { version }));
    setIsBusy(false);
  };
  return (
    <>
      <Button buttonStyle="secondary" disabled={isBusy || isModified} onClick={() => void create()}>
        Create a preview
      </Button>
      {answer?.status === "failed" && <p role="alert">{answer.problem}</p>}
      {answer?.status === "done" && <PreviewLink created={answer.body} version={version} />}
    </>
  );
}

function PreviewLink({
  created,
  version,
}: {
  readonly created: unknown;
  readonly version: number;
}) {
  const { url, expiresAt } = previewCreatedSchema.parse(created);
  return (
    <p>
      <a href={url} target="_blank" rel="noreferrer">
        {`Preview of version ${version} (opens in a new tab)`}
      </a>{" "}
      until {showTime(expiresAt)}
    </p>
  );
}
