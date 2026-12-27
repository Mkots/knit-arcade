import { Link } from "@tanstack/react-router";
import { type ReactElement, useState } from "react";
import { z } from "zod";

import { accountTexts, registerTexts, resetPasswordTexts } from "../../texts/account.ts";
import { headTexts } from "../../texts/heads.ts";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { AccountForm } from "./account-form.tsx";
import { AccountLayout } from "./account-layout.tsx";
import { isLinkToken, useLinkToken } from "./link-token.ts";
import { changePlayer } from "./player-change.ts";

/** Without a link, the page sends one. With a link, it asks for the new password. */
export function ResetPasswordPage(): ReactElement {
  const texts = useTexts(resetPasswordTexts);
  const token = useLinkToken();
  const [refused, setRefused] = useState<string>();
  const isInvalid = typeof token === "string" && (!isLinkToken(token) || token === refused);
  return (
    <AccountLayout title={useTexts(headTexts).reset}>
      {typeof token === "string" && !isInvalid ? (
        <NewPasswordForm key={token} token={token} onInvalid={() => setRefused(token)} />
      ) : (
        <>
          {isInvalid ? <p role="alert">{texts.invalid}</p> : <p>{texts.intro}</p>}
          <RequestForm />
        </>
      )}
      <p>
        <Link to="/sign-in" className="underline">
          {texts.back}
        </Link>
      </p>
    </AccountLayout>
  );
}

function RequestForm(): ReactElement {
  const texts = useTexts(resetPasswordTexts);
  const { address } = useTexts(accountTexts);
  return (
    <AccountForm
      fields={[{ name: "email", label: address, autoComplete: "username" }]}
      submit={texts.submit}
      busy={texts.busy}
      done={texts.sent}
      send={({ email }) =>
        askPlatform("/auth/password-reset", {
          method: "POST",
          body: { email },
          schema: z.object({}),
        })
      }
    />
  );
}

interface NewPasswordFormProps {
  readonly token: string;
  readonly onInvalid: () => void;
}

function NewPasswordForm({ token, onInvalid }: NewPasswordFormProps): ReactElement {
  const texts = useTexts(resetPasswordTexts);
  const { passwordHint } = useTexts(registerTexts);
  return (
    <>
      <p>{texts.choose}</p>
      <AccountForm
        fields={[
          {
            name: "newPassword",
            label: texts.secret,
            autoComplete: "new-password",
            hint: passwordHint,
          },
        ]}
        submit={texts.set}
        busy={texts.setting}
        send={async ({ newPassword }) => {
          try {
            await askPlatform("/auth/password-reset/confirm", {
              method: "POST",
              body: { token, newPassword },
              schema: z.undefined(),
            });
          } catch (error) {
            if (error instanceof PlatformError && error.code === "link_invalid") onInvalid();
            throw error;
          }
        }}
        // Whoever was signed in here is not any more.
        onSuccess={() => changePlayer("/sign-in?after=reset")}
      />
    </>
  );
}
