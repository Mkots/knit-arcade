"use client";

import { Button } from "@payloadcms/ui";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { readInput } from "../panel/form.ts";
import { post } from "../panel/post.ts";

export interface Command {
  /** What is done, also on the button that confirms it. */
  readonly title: string;
  readonly address: string;
  /** Whom or what it affects. */
  readonly target: string;
  /** What will be different afterwards. */
  readonly effect: string;
  /** What is sent besides the reason. */
  readonly content?: object;
  /** What happened, in words, from the answer of the platform. */
  readonly describe: (answer: unknown) => string;
}

interface CommandDialogProps {
  readonly command: Command;
  /** Inputs that the command needs besides the reason. */
  readonly children?: ReactNode;
  readonly onDone: (result: string) => void;
  readonly onClose: () => void;
}

/**
 * Names what a command will do, and asks for its reason. Its key exists as long as the dialog, so neither a double click nor
 * a repetition after a lost answer has a second effect.
 */
export function CommandDialog({ command, children, onDone, onClose }: CommandDialogProps) {
  const { title, target, effect } = command;
  const dialog = useRef<HTMLDialogElement>(null);
  const [heading, description] = [useId(), useId()];
  const { send, state, problem } = useCommand(command, (result) => {
    // Gives the focus back to the button that opened it.
    dialog.current?.close();
    onDone(result);
  });
  const isFixed = state !== "open";

  useEffect(() => dialog.current?.showModal(), []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void send(readInput(event.currentTarget, "reason"));
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      aria-describedby={description}
      onClose={onClose}
      onCancel={(event) => {
        // Escape does not hide a command that is on its way.
        if (state === "sending") event.preventDefault();
      }}
    >
      <h2 id={heading}>{title}</h2>
      <div id={description}>
        <p>
          For: <strong>{target}</strong>
        </p>
        <p>{effect}</p>
      </div>
      <form onSubmit={submit}>
        {/* A repetition has to be the same command, so its input stays as it is. */}
        <fieldset disabled={isFixed}>
          {children}
          <label>
            Reason, 10 to 500 characters, without personal data
            <textarea name="reason" required minLength={10} maxLength={500} rows={3} />
          </label>
        </fieldset>
        {problem !== undefined && <p role="alert">{problem}</p>}
        <div className="arcade__row">
          <Button buttonStyle="secondary" type="submit" disabled={state === "sending"}>
            {state === "unknown" ? "Ask for the result again" : title}
          </Button>
          <Button
            buttonStyle="secondary"
            disabled={state === "sending"}
            onClick={() => dialog.current?.close()}
          >
            Close
          </Button>
        </div>
      </form>
      <output>{state === "sending" ? "Sending" : ""}</output>
    </dialog>
  );
}

const UNKNOWN =
  "The result is not known. Asking again has no second effect. If you close this instead, look at the history first.";

function useCommand({ address, content, describe }: Command, onDone: (result: string) => void) {
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"open" | "sending" | "unknown">("open");
  const [problem, setProblem] = useState<string>();

  const send = async (entered: string) => {
    // The form has no values while it is fixed.
    const sent = state === "unknown" ? reason : entered;
    setReason(sent);
    setState("sending");
    setProblem(undefined);
    const answer = await post(address, { ...content, reason: sent }, key);
    if (answer.status === "done") {
      onDone(describe(answer.body));
      return;
    }
    if (answer.isUnknown) {
      setState("unknown");
      setProblem(UNKNOWN);
      return;
    }
    // A refusal is final for its key, and what is changed now is another command.
    setKey(crypto.randomUUID());
    setState("open");
    setProblem(answer.problem);
  };
  return { send, state, problem };
}
