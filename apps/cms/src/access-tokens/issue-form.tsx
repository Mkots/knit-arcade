"use client";

import {
  issuedTokenSchema,
  type Permission,
  TOKEN_DAYS,
  TOKEN_PERMISSIONS,
} from "@knit-arcade/contracts";
import { Button } from "@payloadcms/ui";
import { type FormEvent, useState } from "react";

import { readInput } from "../panel/form.ts";
import { post } from "../panel/post.ts";
import { TokenValue } from "./token-value.tsx";

interface IssueFormProps {
  readonly permissions: readonly Permission[];
  /** Also after a lost answer, because the token may exist then. */
  readonly onSent: () => void;
}

/** Creates a token, and shows its value once. */
export function IssueForm({ permissions, onSent }: IssueFormProps) {
  const [value, setValue] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [isSending, setIsSending] = useState(false);
  const choices = TOKEN_PERMISSIONS.filter((permission) => permissions.includes(permission));

  const issue = async (form: HTMLFormElement) => {
    const chosen = new FormData(form).getAll("permissions");
    setValue(undefined);
    setProblem(chosen.length === 0 ? "Choose at least one permission." : undefined);
    if (chosen.length === 0) return;

    setIsSending(true);
    const answer = await post("/api/access-tokens/issue", {
      name: readInput(form, "name"),
      days: Number(readInput(form, "days")),
      permissions: chosen,
    });
    setIsSending(false);
    onSent();
    if (answer.status === "failed") {
      setProblem(answer.problem);
      return;
    }
    setValue(issuedTokenSchema.parse(answer.body).token);
    form.reset();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void issue(event.currentTarget);
  };

  if (choices.length === 0)
    return <p>None of your roles allows to edit or publish, so you cannot create a token.</p>;
  return (
    <form aria-label="Create a token" onSubmit={submit}>
      <h2>Create a token</h2>
      <div className="arcade__row">
        <label>
          Name <input name="name" required maxLength={80} autoComplete="off" />
        </label>
        <label>
          Lifetime in days, 1 to {TOKEN_DAYS.max}
          <input
            name="days"
            type="number"
            required
            min={1}
            max={TOKEN_DAYS.max}
            defaultValue={TOKEN_DAYS.default}
          />
        </label>
      </div>
      <fieldset>
        <legend>Permissions</legend>
        {choices.map((permission) => (
          <label key={permission}>
            <input type="checkbox" name="permissions" value={permission} /> {permission}
          </label>
        ))}
      </fieldset>
      <Button buttonStyle="secondary" type="submit" disabled={isSending}>
        Create
      </Button>
      {problem !== undefined && <p role="alert">{problem}</p>}
      <output>{value !== undefined && <TokenValue key={value} value={value} />}</output>
    </form>
  );
}
