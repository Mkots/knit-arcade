import { type ReactElement, type ReactNode, useEffect, useId, useRef } from "react";

import { Button } from "./button.tsx";

interface DialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly closeLabel: string;
  /** Escape or the button that closes. Neither carries out the action of the dialog. */
  readonly onClose: () => void;
  /** The question or the form, with the buttons for the action. */
  readonly children: ReactNode;
}

/** The browser keeps the focus inside, and makes everything behind the dialog inert. */
// [impl:app-shell/fr-010#1]
export function Dialog({ open, title, closeLabel, onClose, children }: DialogProps): ReactElement {
  const element = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = element.current;
    if (!open || dialog === null) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      const target = opener?.isConnected === true ? opener : document.querySelector("main");
      if (target instanceof HTMLElement) target.focus();
    };
  }, [open]);

  return (
    <dialog
      ref={element}
      aria-labelledby={titleId}
      onClose={onClose}
      className="rounded-patch bg-linen text-ink shadow-patch open:animate-appear m-auto w-full max-w-lg border-0 p-0 backdrop:bg-black/50"
    >
      <div className="stitched flex flex-col items-start gap-4 p-6 wrap-anywhere">
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        {children}
        <Button onClick={onClose}>{closeLabel}</Button>
      </div>
    </dialog>
  );
}
