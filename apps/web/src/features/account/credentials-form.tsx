import type { Credentials } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { accountTexts } from "../../texts/account.ts";
import { useTexts } from "../language/texts.ts";
import { AccountForm } from "./account-form.tsx";

interface CredentialsFormProps {
  readonly submit: string;
  readonly busy: string;
  readonly passwordHint?: string;
  /** Tells password managers whether to suggest a password or to fill in a stored one. */
  readonly passwordAutoComplete: "new-password" | "current-password";
  readonly send: (credentials: Credentials) => Promise<unknown>;
  readonly onSuccess: () => void;
}

/** The two fields with which a guest becomes a player. */
export function CredentialsForm(props: CredentialsFormProps): ReactElement {
  const { passwordHint, passwordAutoComplete, send, ...form } = props;
  const texts = useTexts(accountTexts);
  return (
    <AccountForm
      {...form}
      send={({ email, password }) => send({ email, password })}
      fields={[
        { name: "email", label: texts.address, autoComplete: "username" },
        {
          name: "password",
          label: texts.secret,
          autoComplete: passwordAutoComplete,
          hint: passwordHint,
        },
      ]}
    />
  );
}
