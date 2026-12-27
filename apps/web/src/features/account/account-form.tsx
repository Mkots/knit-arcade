import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { type ReactElement, useEffect, useId, useRef } from "react";

import { ActionButton } from "../app-shell/action-button.tsx";
import { useLanguage } from "../language/texts.ts";
import { describeFailure } from "./describe-failure.ts";

interface FormField {
  /** As the platform calls it, so that a refusal finds it. */
  readonly name: "email" | "password" | "currentPassword" | "newPassword";
  readonly label: string;
  /** Tells password managers what belongs here. */
  readonly autoComplete: "username" | "email" | "new-password" | "current-password";
  readonly hint?: string | undefined;
}

export type FormValues = Readonly<Record<FormField["name"], string>>;

interface AccountFormProps {
  readonly fields: readonly FormField[];
  readonly submit: string;
  readonly busy: string;
  readonly send: (values: FormValues) => Promise<unknown>;
  readonly onSuccess?: () => void;
  /** Said after a success if the visitor stays and can use the form again. Without it, the page is about to be left. */
  readonly done?: string;
}

/** A form about an account. The platform decides about the rules, and the form shows the answer at the right place. */
export function AccountForm(props: AccountFormProps): ReactElement {
  const { fields, submit, busy, send, onSuccess, done } = props;
  const language = useLanguage();
  const form = useRef<HTMLFormElement>(null);
  const isHydrated = useHydrated();
  const { mutate, error, isPending, isSuccess } = useMutation({
    mutationFn: send,
    // Also after the form is gone, for example because its dialog was closed meanwhile.
    onSuccess: () => onSuccess?.(),
  });
  const isBusy = isPending || (isSuccess && done === undefined);
  // The state changes with the next rendering, and a second press may come before.
  const isSending = useRef(false);
  const names = fields.map(({ name }) => name);
  const failure = error === null ? { fields: {} } : describeFailure(error, language, names);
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
        const sent = event.currentTarget;
        mutate(readValues(sent), {
          onError: () => {
            isSending.current = false;
            for (const input of sent.querySelectorAll("input")) {
              if (input.type === "password") input.value = "";
            }
          },
          onSuccess: () => {
            if (done === undefined) return;
            isSending.current = false;
            sent.reset();
          },
        });
      }}
    >
      {failure.form !== undefined && (
        <p role="alert" tabIndex={-1} data-failure className="text-berry-deep font-bold">
          {failure.form}
        </p>
      )}
      {fields.map((field) => (
        <Field key={field.name} {...field} failure={failure.fields[field.name]} />
      ))}
      <ActionButton
        type="submit"
        disabled={!isHydrated}
        aria-disabled={isBusy}
        aria-busy={isBusy}
        className="aria-busy:cursor-progress"
      >
        {isBusy ? busy : submit}
      </ActionButton>
      {isSuccess && done !== undefined && <output>{done}</output>}
    </form>
  );
}

interface FieldProps extends FormField {
  readonly failure: string | undefined;
}

function Field({ label, name, hint, failure, autoComplete }: FieldProps): ReactElement {
  // A page can have several forms with the same field.
  const id = useId();
  const [hintId, failureId] = [`${id}-hint`, `${id}-failure`];
  const described = [
    ...(failure === undefined ? [] : [failureId]),
    ...(hint === undefined ? [] : [hintId]),
  ];
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={name === "email" ? "email" : "password"}
        autoComplete={autoComplete}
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

function readValues(form: HTMLFormElement): FormValues {
  const data = new FormData(form);
  const read = (name: FormField["name"]): string => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    email: read("email"),
    password: read("password"),
    currentPassword: read("currentPassword"),
    newPassword: read("newPassword"),
  };
}
