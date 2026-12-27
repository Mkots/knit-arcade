import { accountSchema, type Credentials } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { signInTexts } from "../../texts/account.ts";
import { askPlatform } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { AccountLayout } from "./account-layout.tsx";
import { CredentialsForm } from "./credentials-form.tsx";
import { changePlayer } from "./player-change.ts";
import { checkReturnPath } from "./return-path.ts";

const send = (credentials: Credentials) =>
  askPlatform("/auth/sign-in", { method: "POST", body: credentials, schema: accountSchema });

export function SignInForm({ to }: { readonly to: string | undefined }): ReactElement {
  const texts = useTexts(signInTexts);
  return (
    <AccountLayout title={texts.title}>
      <p>{texts.intro}</p>
      <CredentialsForm
        submit={texts.submit}
        busy={texts.busy}
        passwordAutoComplete="current-password"
        send={send}
        onSuccess={() => changePlayer(checkReturnPath(to))}
      />
      <p>
        {texts.other}{" "}
        <Link to="/register" search={{ to }} className="underline">
          {texts.otherLink}
        </Link>
      </p>
    </AccountLayout>
  );
}
