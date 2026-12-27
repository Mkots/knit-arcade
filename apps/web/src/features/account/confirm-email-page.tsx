import { emailConfirmationResultSchema } from "@knit-arcade/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { confirmEmailTexts } from "../../texts/account.ts";
import { headTexts } from "../../texts/heads.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { AccountLayout } from "./account-layout.tsx";
import { refreshAccount } from "./account-query.ts";
import { ActionFailure } from "./action-failure.tsx";
import { isLinkToken, useLinkToken } from "./link-token.ts";

/** Opening the page sends nothing, because programs that check emails open links as well. Only the button confirms. */
export function ConfirmEmailPage(): ReactElement {
  const texts = useTexts(confirmEmailTexts);
  const token = useLinkToken();
  return (
    <AccountLayout title={useTexts(headTexts).confirmEmail}>
      {typeof token === "string" && isLinkToken(token) ? (
        <Confirmation key={token} token={token} />
      ) : (
        // A link that was cut, or none at all. Until the page runs, nobody knows.
        token !== undefined && <p role="alert">{texts.invalid}</p>
      )}
      <p>
        <Link to="/account" className="underline">
          {texts.account}
        </Link>
      </p>
    </AccountLayout>
  );
}

/** After these answers, the button would do nothing more. */
const FINAL = { link_invalid: "invalid", email_taken: "taken" } as const;

function Confirmation({ token }: { readonly token: string }): ReactElement {
  const texts = useTexts(confirmEmailTexts);
  const client = useQueryClient();
  const { mutate, data, error, isPending } = useMutation({
    mutationFn: () =>
      askPlatform("/auth/email/confirm", {
        method: "POST",
        body: { token },
        schema: emailConfirmationResultSchema,
      }),
    onSuccess: () => refreshAccount(client),
  });
  if (data !== undefined) return <output>{texts[data.result]}</output>;
  const code = error instanceof PlatformError ? error.code : undefined;
  if (code === "link_invalid" || code === "email_taken") {
    return <p role="alert">{texts[FINAL[code]]}</p>;
  }
  return (
    <>
      <p>{texts.intro}</p>
      <ActionFailure error={error} />
      <ActionButton disabled={isPending} onClick={() => mutate()}>
        {texts.submit}
      </ActionButton>
    </>
  );
}
