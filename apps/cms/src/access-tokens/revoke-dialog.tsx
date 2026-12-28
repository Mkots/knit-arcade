"use client";

import { revokedTokenSchema } from "@knit-arcade/contracts";
import { Button } from "@payloadcms/ui";
import { useEffect, useId, useRef, useState } from "react";

import { post } from "../panel/post.ts";
import type { Token } from "./page.tsx";

interface RevokeDialogProps {
  readonly token: Token;
  readonly onDone: (result: string) => void;
  readonly onClose: () => void;
}

/** Asks before a token ends for good. It needs no key, because a second revocation changes nothing. */
export function RevokeDialog({ token: { id, name }, onDone, onClose }: RevokeDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [heading, description] = [useId(), useId()];
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();
  useEffect(() => dialog.current?.showModal(), []);

  const revoke = async () => {
    setIsSending(true);
    setProblem(undefined);
    const answer = await post(`/api/access-tokens/${id}/revoke`);
    setIsSending(false);
    if (answer.status === "failed") {
      setProblem(answer.isUnknown ? UNKNOWN : answer.problem);
      return;
    }
    dialog.current?.close();
    onDone(describeResult(name, revokedTokenSchema.parse(answer.body).scheduled));
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      aria-describedby={description}
      onClose={onClose}
      onCancel={(event) => {
        if (isSending) event.preventDefault();
      }}
    >
      <h2 id={heading}>Revoke the token</h2>
      <div id={description}>
        <p>
          For: <strong>{name}</strong>
        </p>
        <p>
          Every program that uses it is refused from now on. This cannot be undone. Publications
          that it has scheduled stay.
        </p>
      </div>
      {problem !== undefined && <p role="alert">{problem}</p>}
      <div className="arcade__row">
        <Button buttonStyle="secondary" disabled={isSending} onClick={() => void revoke()}>
          Revoke the token
        </Button>
        <Button
          buttonStyle="secondary"
          disabled={isSending}
          onClick={() => dialog.current?.close()}
        >
          Close
        </Button>
      </div>
      <output>{isSending ? "Sending" : ""}</output>
    </dialog>
  );
}

const UNKNOWN = "The result is not known. Revoke it again, which has no second effect.";

function describeResult(name: string, scheduled: number): string {
  const stays =
    scheduled === 1 ? "1 scheduled publication stays" : `${scheduled} scheduled publications stay`;
  return `${name} is revoked. ${stays}.`;
}
