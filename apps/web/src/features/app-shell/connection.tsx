import { Mascot } from "@knit-arcade/ui";
import { onlineManager } from "@tanstack/react-query";
import { type ReactElement, useSyncExternalStore } from "react";

import { shellTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";

/** The message that says why an action has to wait. It only exists without a connection. */
export const CONNECTION_ID = "connection";

/** Whether the browser has a connection. The queries follow the same source, and load again when it is back. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  );
}

/** Says that the connection is lost. The content of the page stays. */
// [impl:app-shell/fr-014#1]
export function Connection(): ReactElement {
  const texts = useTexts(shellTexts);
  const isOnline = useIsOnline();
  return (
    <output className="sticky top-0 z-20 block">
      <span
        hidden={isOnline}
        className="bg-linen border-seam flex items-center gap-4 border-b px-4 py-1"
      >
        {/* Always there, because without a connection it is too late to load the picture. */}
        <Mascot mood="sad" />
        {!isOnline && (
          <span id={CONNECTION_ID} className="min-w-0 flex-1 wrap-anywhere">
            {texts.offline}
          </span>
        )}
      </span>
    </output>
  );
}
