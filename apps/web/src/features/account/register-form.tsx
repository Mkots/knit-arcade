import { accountSchema, type Credentials } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useRef } from "react";

import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { AccountLayout } from "./account-layout.tsx";
import { CredentialsForm } from "./credentials-form.tsx";
import { changePlayer } from "./player-change.ts";
import { checkReturnPath } from "./return-path.ts";
import { texts } from "./texts.en.ts";

const { register } = texts;

/** After these answers nobody knows whether the account exists, so the next attempt has to be the same one. */
const UNDECIDED = new Set(["unavailable", "rate_limited"]);

// [impl:player-identity/fr-001#1]
export function RegisterForm({ to }: { readonly to: string | undefined }): ReactElement {
  const key = useRef<string>(undefined);
  const send = async (credentials: Credentials): Promise<void> => {
    key.current ??= crypto.randomUUID();
    try {
      await askPlatform("/auth/register", {
        method: "POST",
        idempotencyKey: key.current,
        body: credentials,
        schema: accountSchema,
      });
    } catch (error) {
      if (!(error instanceof PlatformError && UNDECIDED.has(error.code))) key.current = undefined;
      throw error;
    }
  };
  return (
    <AccountLayout title={register.title}>
      <p>{register.intro}</p>
      <CredentialsForm
        submit={register.submit}
        busy={register.busy}
        passwordHint={register.passwordHint}
        passwordAutoComplete="new-password"
        send={send}
        onSuccess={() => changePlayer(checkReturnPath(to))}
      />
      <p className="text-bark text-sm">
        {register.legal}{" "}
        <a href="/pages/privacy" className="underline">
          {register.privacy}
        </a>{" "}
        <a href="/pages/terms" className="underline">
          {register.terms}
        </a>
      </p>
      <p>
        {register.other}{" "}
        <Link to="/sign-in" search={{ to }} className="underline">
          {register.otherLink}
        </Link>
      </p>
    </AccountLayout>
  );
}
