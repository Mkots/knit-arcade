"use client";

import { Button, useAuth, useDocumentInfo, useField } from "@payloadcms/ui";
import { useState } from "react";
import { z } from "zod";

import { Frame } from "../panel/frame.tsx";
import { post } from "../panel/post.ts";
import { linkSchema, PasswordLink } from "./password-link.tsx";

const stateSchema = z.object({ state: z.string() });

/** What an administrator can do with the account of another one, besides its name, address and roles. */
export function AdministratorActions() {
  const { permissions } = useAuth();
  const { id } = useDocumentInfo();
  const { value: state, setValue: setState } = useField<string>({ path: "state" });
  const [link, setLink] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  const send = async (action: "link" | "deactivate" | "reactivate") => {
    setIsSending(true);
    setProblem(undefined);
    setLink(undefined);
    const answer = await post(`/api/administrators/${id}/${action}`);
    setIsSending(false);
    if (answer.status === "failed") setProblem(answer.problem);
    else if (action === "link") setLink(linkSchema.parse(answer.body).link);
    else setState(stateSchema.parse(answer.body).state, true);
  };

  const mayManage = permissions?.collections?.["administrators"]?.update !== undefined;
  if (id === undefined || !mayManage) return null;
  return (
    <Frame>
      <section aria-label="Access">
        {state === "deactivated" ? (
          <Button
            buttonStyle="secondary"
            disabled={isSending}
            onClick={() => void send("reactivate")}
          >
            Reactivate
          </Button>
        ) : (
          <>
            <Button buttonStyle="secondary" disabled={isSending} onClick={() => void send("link")}>
              Create a new link for the password
            </Button>
            <Button
              buttonStyle="secondary"
              disabled={isSending}
              onClick={() => void send("deactivate")}
            >
              Deactivate
            </Button>
          </>
        )}
        {problem !== undefined && <p role="alert">{problem}</p>}
        {link !== undefined && <PasswordLink link={link} />}
      </section>
    </Frame>
  );
}
