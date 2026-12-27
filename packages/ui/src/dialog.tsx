import { type ReactElement, type ReactNode, useEffect, useId, useRef } from "react";

import { Button } from "./button.tsx";

interface DialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly closeLabel: string;
  /** Escape or the button that closes. Neither carries out the action of the dialog. */
  readonly onClose: () => void;
  /** While this is false, neither Escape nor the button closes the dialog. */
  readonly canClose?: boolean;
  /** Begins with the focus on the button that closes, for a question that has to be refused by an accidental key. */
  readonly startsWithClose?: boolean;
  /** The question or the form, with the buttons for the action. */
  readonly children: ReactNode;
}

/** The browser keeps the focus inside, and makes everything behind the dialog inert. */
// [impl:app-shell/fr-010#1]
export function Dialog({
  open,
  title,
  closeLabel,
  onClose,
  canClose = true,
  startsWithClose = false,
  children,
}: DialogProps): ReactElement {
  const element = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = element.current;
    if (!open || dialog === null) return;
    const opener = document.activeElement;
    dialog.showModal();
    if (startsWithClose) close.current?.focus();
    return () => {
      dialog.close();
      const target = opener?.isConnected === true ? opener : document.querySelector("main");
      if (target instanceof HTMLElement) target.focus();
    };
  }, [open, startsWithClose]);

  return (
    <dialog
      ref={element}
      aria-labelledby={titleId}
      onClose={onClose}
      // The browser would say a moment after Escape that it has closed the dialog. Whoever opens the next one in between would lose it.
      onCancel={(event) => {
        event.preventDefault();
        if (canClose) onClose();
      }}
      // A browser closes a dialog at the second Escape in any case, unless it is told not to.
      closedby={canClose ? "closerequest" : "none"}
      className="rounded-patch bg-linen text-ink shadow-patch open:animate-appear m-auto w-full max-w-lg border-0 p-0 backdrop:bg-black/50"
    >
      <div className="stitched flex flex-col items-start gap-4 p-6 wrap-anywhere">
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        {children}
        <Button
          ref={close}
          {...(!canClose && { "aria-disabled": true })}
          onClick={() => {
            if (canClose) onClose();
          }}
        >
          {closeLabel}
        </Button>
      </div>
    </dialog>
  );
}
