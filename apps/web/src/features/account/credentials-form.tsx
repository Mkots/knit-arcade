import type { Credentials } from "@knit-arcade/contracts";
import { Button } from "@knit-arcade/ui";
import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { type ComponentProps, type ReactElement, useEffect, useRef } from "react";

import { accountTexts } from "../../texts/account.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeFailure } from "./describe-failure.ts";

interface CredentialsFormProps {
  readonly submit: string;
  readonly busy: string;
  readonly passwordHint?: string;
  /** Tells password managers whether to suggest a password or to fill in a stored one. */
  readonly passwordAutoComplete: "new-password" | "current-password";
  readonly send: (credentials: Credentials) => Promise<unknown>;
  readonly onSuccess: () => void;
}

/** The two fields with which a guest becomes a player. The platform decides about the rules, and the form shows the answer. */
export function CredentialsForm(props: CredentialsFormProps): ReactElement {
  const { submit, busy, passwordHint, passwordAutoComplete, send, onSuccess } = props;
  const texts = useTexts(accountTexts);
  const language = useLanguage();
  const form = useRef<HTMLFormElement>(null);
  const isHydrated = useHydrated();
  const { mutate, error, isPending, isSuccess } = useMutation({ mutationFn: send, onSuccess });
  const isBusy = isPending || isSuccess;
  // The state changes with the next rendering, and a second press may come before.
  const isSending = useRef(false);
  const failure = error === null ? {} : describeFailure(error, language);
  useFailureFocus(form, error);

  return (
    <form
      ref={form}
      // Before the page is ready, the browser would send the form by itself. Then nothing may get into the address.
      method="post"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (isSending.current) return;
        isSending.current = true;
        const data = new FormData(event.currentTarget);
        const credentials = {
          email: readText(data, "email"),
          password: readText(data, "password"),
        };
        const password = event.currentTarget.elements.namedItem("password");
        mutate(credentials, {
          onError: () => {
            isSending.current = false;
            if (password instanceof HTMLInputElement) password.value = "";
          },
        });
      }}
    >
      {failure.form !== undefined && (
        <p role="alert" tabIndex={-1} data-failure className="text-berry-deep font-bold">
          {failure.form}
        </p>
      )}
      <Field
        label={texts.address}
        name="email"
        type="email"
        autoComplete="username"
        failure={failure.email}
      />
      <Field
        label={texts.secret}
        name="password"
        type="password"
        autoComplete={passwordAutoComplete}
        hint={passwordHint}
        failure={failure.password}
      />
      <Button
        type="submit"
        disabled={!isHydrated}
        aria-disabled={isBusy}
        aria-busy={isBusy}
        className="aria-disabled:cursor-progress aria-disabled:bg-bark"
      >
        {isBusy ? busy : submit}
      </Button>
    </form>
  );
}

interface FieldProps extends ComponentProps<"input"> {
  readonly label: string;
  readonly name: string;
  readonly hint?: string | undefined;
  readonly failure: string | undefined;
}

function Field({ label, name, hint, failure, ...input }: FieldProps): ReactElement {
  const [hintId, failureId] = [`${name}-hint`, `${name}-failure`];
  const described = [
    ...(failure === undefined ? [] : [failureId]),
    ...(hint === undefined ? [] : [hintId]),
  ];
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="font-bold">
        {label}
      </label>
      <input
        {...input}
        id={name}
        name={name}
        required
        aria-invalid={failure !== undefined}
        aria-describedby={described.length === 0 ? undefined : described.join(" ")}
        {...(failure !== undefined && { "data-failure": true })}
        className="border-bark bg-wool text-ink focus-visible:ring-ink aria-invalid:border-berry-deep w-full rounded-lg border-2 px-4 py-3 focus-visible:ring-2"
      />
      {failure !== undefined && (
        <p id={failureId} className="text-berry-deep font-bold">
          {failure}
        </p>
      )}
      {hint !== undefined && (
        <p id={hintId} className="text-bark text-sm">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Leads to the first problem, so that nobody has to search for it. */
function useFailureFocus(
  form: { readonly current: HTMLFormElement | null },
  error: Error | null,
): void {
  useEffect(() => {
    if (error !== null) form.current?.querySelector<HTMLElement>("[data-failure]")?.focus();
  }, [form, error]);
}

function readText(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}
