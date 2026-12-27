import type { ReactElement } from "react";
import { z } from "zod";

import { passwordSectionTexts, registerTexts } from "../../texts/account.ts";
import { askPlatform } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { AccountForm } from "./account-form.tsx";

/** This browser stays signed in, so nothing about the player changes here. */
export function PasswordSection(): ReactElement {
  const texts = useTexts(passwordSectionTexts);
  const { passwordHint } = useTexts(registerTexts);
  return (
    <>
      <p>{texts.explanation}</p>
      <AccountForm
        fields={[
          { name: "currentPassword", label: texts.current, autoComplete: "current-password" },
          {
            name: "newPassword",
            label: texts.next,
            autoComplete: "new-password",
            hint: passwordHint,
          },
        ]}
        submit={texts.submit}
        busy={texts.busy}
        done={texts.done}
        send={({ currentPassword, newPassword }) =>
          askPlatform("/account/password", {
            method: "PUT",
            body: { currentPassword, newPassword },
            schema: z.undefined(),
          })
        }
      />
    </>
  );
}
