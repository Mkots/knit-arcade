"use client";

import { Button, useFormModified } from "@payloadcms/ui";

interface PublishButtonsProps {
  readonly canWithdraw: boolean;
  readonly isBusy: boolean;
  readonly onChoose: (operation: "publish" | "withdraw") => void;
}

/** Sends the saved version. Input that is not saved is in no version, so it has to be saved first. */
export function PublishButtons({ canWithdraw, isBusy, onChoose }: PublishButtonsProps) {
  const isModified = useFormModified();
  const isDisabled = isBusy || isModified;
  return (
    <>
      {isModified && <p>Save your changes before you publish.</p>}
      {/* The primary style of Payload has too little contrast for WCAG 2.2 AA. */}
      <Button buttonStyle="secondary" disabled={isDisabled} onClick={() => onChoose("publish")}>
        Publish
      </Button>
      {canWithdraw && (
        <Button buttonStyle="secondary" disabled={isDisabled} onClick={() => onChoose("withdraw")}>
          Withdraw
        </Button>
      )}
    </>
  );
}
