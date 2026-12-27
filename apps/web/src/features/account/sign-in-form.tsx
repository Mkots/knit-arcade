import { accountSchema, type Credentials } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { signInTexts } from "../../texts/account.ts";
import { headTexts } from "../../texts/heads.ts";
import { askPlatform } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { AccountLayout } from "./account-layout.tsx";
import { CredentialsForm } from "./credentials-form.tsx";
import { changePlayer } from "./player-change.ts";
import { checkReturnPath } from "./return-path.ts";

const send = (credentials: Credentials) =>
  askPlatform("/auth/sign-in", { method: "POST", body: credentials, schema: accountSchema });

interface SignInFormProps {
  readonly to: string | undefined;
  /** The visitor has just set a new password. */
  readonly isAfterReset: boolean;
}

export function SignInForm({ to, isAfterReset }: SignInFormProps): ReactElement {
  const texts = useTexts(signInTexts);
  return (
    <AccountLayout title={useTexts(headTexts).signIn}>
      {isAfterReset ? <output>{texts.afterReset}</output> : <p>{texts.intro}</p>}
      <CredentialsForm
        submit={texts.submit}
        busy={texts.busy}
        passwordAutoComplete="current-password"
        send={send}
        onSuccess={() => changePlayer(checkReturnPath(to))}
      />
      <p>
        <Link to="/reset-password" className="underline">
          {texts.forgotten}
        </Link>
      </p>
      <p>
        {texts.other}{" "}
        <Link to="/register" search={{ to }} className="underline">
          {texts.otherLink}
        </Link>
      </p>
    </AccountLayout>
  );
}
