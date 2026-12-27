import { Button, Dialog } from "@knit-arcade/ui";
import { useMutation } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";

import { testPartsTexts } from "../../texts/test-parts.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";

/** Buttons, an action for the backend, and a dialog with an action. */
export function TestActions(): ReactElement {
  const texts = useTexts(testPartsTexts);
  const { number } = formatsFor(useLanguage());
  const [isOpen, setIsOpen] = useState(false);
  const [isFaded, setIsFaded] = useState(false);
  const [unraveled, setUnraveled] = useState(0);
  const send = useMutation({ mutationFn: () => fetch("/test/data", { method: "POST" }) });
  return (
    <section className="flex flex-col items-start gap-4">
      <h2 className="text-xl font-bold">{texts.controls}</h2>
      <Button>{texts.press}</Button>
      <Button disabled>{texts.disabled}</Button>
      <ActionButton onClick={() => send.mutate()}>{texts.send}</ActionButton>
      <Button onClick={() => setIsOpen(true)}>{texts.dialogOpen}</Button>
      {!isFaded && (
        <Button
          onClick={() => {
            setIsOpen(true);
            // After the dialog has seen who opened it.
            setTimeout(() => setIsFaded(true));
          }}
        >
          {texts.dialogOpenFading}
        </Button>
      )}
      <output>{texts.sent(number(unraveled))}</output>
      <Dialog
        open={isOpen}
        title={texts.dialogTitle}
        closeLabel={texts.dialogClose}
        onClose={() => setIsOpen(false)}
      >
        <p>{texts.dialogText}</p>
        <Button
          onClick={() => {
            setUnraveled(unraveled + 1);
            setIsOpen(false);
          }}
        >
          {texts.dialogAction}
        </Button>
      </Dialog>
    </section>
  );
}
