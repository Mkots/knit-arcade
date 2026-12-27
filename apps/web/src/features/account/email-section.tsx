import { type Account, accountSchema } from "@knit-arcade/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { z } from "zod";

import { emailSectionTexts, passwordSectionTexts } from "../../texts/account.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { AccountForm } from "./account-form.tsx";
import { storeAccount, useKnownAccount } from "./account-query.ts";
import { ActionFailure } from "./action-failure.tsx";

/** The address with its state, and the ways to confirm or to replace it. */
export function EmailSection(): ReactElement | null {
  const texts = useTexts(emailSectionTexts);
  const { current } = useTexts(passwordSectionTexts);
  const client = useQueryClient();
  const account = useKnownAccount();
  if (account === undefined) return null;
  return (
    <>
      <AddressState account={account} />
      <p>{texts.explanation}</p>
      <AccountForm
        fields={[
          { name: "email", label: texts.address, autoComplete: "email" },
          { name: "currentPassword", label: current, autoComplete: "current-password" },
        ]}
        submit={texts.submit}
        busy={texts.busy}
        done={texts.done}
        send={async ({ email, currentPassword }) => {
          const changed = await askPlatform("/account/email", {
            method: "PUT",
            body: { email, currentPassword },
            schema: accountSchema,
          });
          storeAccount(client, changed);
        }}
      />
    </>
  );
}

function AddressState({ account }: { readonly account: Account }): ReactElement {
  const texts = useTexts(emailSectionTexts);
  const { email, emailConfirmed, pendingEmail } = account;
  return (
    <>
      <p className="wrap-anywhere">
        {email}
        <span className="text-bark block text-sm">
          {emailConfirmed ? texts.confirmed : texts.unconfirmed}
        </span>
      </p>
      {pendingEmail !== null && <p className="wrap-anywhere">{texts.pending(pendingEmail)}</p>}
      {!emailConfirmed && <SendAgain />}
    </>
  );
}

function SendAgain(): ReactElement {
  const texts = useTexts(emailSectionTexts);
  const { mutate, error, isPending, isSuccess } = useMutation({
    mutationFn: () =>
      askPlatform("/account/email/verification", { method: "POST", schema: z.object({}) }),
  });
  return (
    <div className="flex flex-col items-start gap-4">
      <ActionFailure error={error} />
      <ActionButton disabled={isPending} onClick={() => mutate()}>
        {texts.again}
      </ActionButton>
      {isSuccess && <output>{texts.sent}</output>}
    </div>
  );
}
