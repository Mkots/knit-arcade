import { accountSchema, type Credentials } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { askPlatform } from "../gateway/ask-platform.ts";
import { AccountLayout } from "./account-layout.tsx";
import { CredentialsForm } from "./credentials-form.tsx";
import { changePlayer } from "./player-change.ts";
import { checkReturnPath } from "./return-path.ts";
import { texts } from "./texts.en.ts";

const { signIn } = texts;

const send = (credentials: Credentials) =>
  askPlatform("/auth/sign-in", { method: "POST", body: credentials, schema: accountSchema });

export function SignInForm({ to }: { readonly to: string | undefined }): ReactElement {
  return (
    <AccountLayout title={signIn.title}>
      <p>{signIn.intro}</p>
      <CredentialsForm
        submit={signIn.submit}
        busy={signIn.busy}
        passwordAutoComplete="current-password"
        send={send}
        onSuccess={() => changePlayer(checkReturnPath(to))}
      />
      <p>
        {signIn.other}{" "}
        <Link to="/register" search={{ to }} className="underline">
          {signIn.otherLink}
        </Link>
      </p>
    </AccountLayout>
  );
}
