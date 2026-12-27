import { Dialog } from "@knit-arcade/ui";
import { useMutation } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { z } from "zod";

import { leaveSectionTexts, passwordSectionTexts } from "../../texts/account.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { askPlatform, downloadFromPlatform } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { AccountForm } from "./account-form.tsx";
import { ActionFailure } from "./action-failure.tsx";
import { changePlayer } from "./player-change.ts";

/** Taking the data along, and leaving for good. */
export function LeaveSection(): ReactElement {
  const texts = useTexts(leaveSectionTexts);
  const [isAsking, setIsAsking] = useState(false);
  return (
    <div className="flex flex-col items-start gap-4">
      <Export />
      <p>{texts.deletion}</p>
      <ActionButton onClick={() => setIsAsking(true)}>{texts.open}</ActionButton>
      <Dialog
        open={isAsking}
        title={texts.dialog}
        closeLabel={texts.cancel}
        onClose={() => setIsAsking(false)}
      >
        {isAsking && <Deletion />}
      </Dialog>
    </div>
  );
}

function Export(): ReactElement {
  const texts = useTexts(leaveSectionTexts);
  const { mutate, error, isPending } = useMutation({
    mutationFn: async () => {
      const { name, content } = await downloadFromPlatform("/account/export");
      saveFile(name, content);
    },
  });
  return (
    <>
      <p>{texts.export}</p>
      <ActionFailure error={error} />
      <ActionButton disabled={isPending} onClick={() => mutate()}>
        {isPending ? texts.downloading : texts.download}
      </ActionButton>
    </>
  );
}

/** Hands a file to the browser, as if the visitor had followed a link to it. */
function saveFile(name: string, content: Blob): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(content);
  link.download = name;
  link.click();
  // The browser reads the content after this task.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Says what is lost before it asks for the password. */
function Deletion(): ReactElement {
  const texts = useTexts(leaveSectionTexts);
  const { current } = useTexts(passwordSectionTexts);
  return (
    <>
      <p>{texts.losses}</p>
      <ul className="list-disc pl-6">
        <li>{texts.lossName}</li>
        <li>{texts.lossValue}</li>
        <li>{texts.lossProgress}</li>
      </ul>
      <p>{texts.backups}</p>
      <AccountForm
        fields={[{ name: "currentPassword", label: current, autoComplete: "current-password" }]}
        submit={texts.submit}
        busy={texts.busy}
        send={({ currentPassword }) =>
          askPlatform("/account/delete", {
            method: "POST",
            body: { currentPassword },
            schema: z.undefined(),
          })
        }
        onSuccess={() => changePlayer("/")}
      />
    </>
  );
}
