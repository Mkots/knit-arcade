import { accountSchema, type Credentials } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useRef } from "react";

import { registerTexts } from "../../texts/account.ts";
import { headTexts } from "../../texts/heads.ts";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { addressIn } from "../language/languages.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { AccountLayout } from "./account-layout.tsx";
import { CredentialsForm } from "./credentials-form.tsx";
import { changePlayer } from "./player-change.ts";
import { checkReturnPath } from "./return-path.ts";

/** After these answers nobody knows whether the account exists, so the next attempt has to be the same one. */
const UNDECIDED = new Set(["unavailable", "rate_limited"]);

// [impl:player-identity/fr-001#1]
export function RegisterForm({ to }: { readonly to: string | undefined }): ReactElement {
  const texts = useTexts(registerTexts);
  const language = useLanguage();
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
    <AccountLayout title={useTexts(headTexts).register}>
      <p>{texts.intro}</p>
      <CredentialsForm
        submit={texts.submit}
        busy={texts.busy}
        passwordHint={texts.passwordHint}
        passwordAutoComplete="new-password"
        send={send}
        onSuccess={() => changePlayer(checkReturnPath(to))}
      />
      <p className="text-bark text-sm">
        {texts.legal}{" "}
        <a href={addressIn(language, "/pages/privacy")} className="underline">
          {texts.privacy}
        </a>{" "}
        <a href={addressIn(language, "/pages/terms")} className="underline">
          {texts.terms}
        </a>
      </p>
      <p>
        {texts.other}{" "}
        <Link to="/sign-in" search={{ to }} className="underline">
          {texts.otherLink}
        </Link>
      </p>
    </AccountLayout>
  );
}
