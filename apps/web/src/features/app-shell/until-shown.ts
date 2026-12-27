import { notifyManager } from "@tanstack/react-query";

/**
 * Waits until the page shows what the queries have loaded. They tell their components a moment after their promise is fulfilled, and a
 * dialog that closes in between gives the focus back to a button that is about to disappear.
 */
export function untilShown(): Promise<void> {
  return new Promise((resolve) => {
    notifyManager.schedule(() => resolve());
  });
}
