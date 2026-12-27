import { Button, Dialog } from "@knit-arcade/ui";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";

import { sessionTexts } from "../../texts/play.ts";
import { useTexts } from "../language/texts.ts";

interface LeaveQuestion {
  readonly isOpen: boolean;
  /** Asks the player. A question that is open already is answered with no. */
  readonly ask: () => Promise<boolean>;
  readonly answer: (isLeaving: boolean) => void;
}

/** The question before a paid session ends. It goes away with the session. */
export function useLeaveQuestion(isRunning: boolean): LeaveQuestion {
  const [isAsking, setIsAsking] = useState(false);
  const resolve = useRef<(isLeaving: boolean) => void>(undefined);

  const answer = useCallback((isLeaving: boolean) => {
    resolve.current?.(isLeaving);
    resolve.current = undefined;
  }, []);
  const ask = async (): Promise<boolean> => {
    answer(false);
    const { promise, resolve: give } = Promise.withResolvers<boolean>();
    resolve.current = give;
    setIsAsking(true);
    const isLeaving = await promise;
    // Another question may have taken the place of this one.
    if (resolve.current === undefined) setIsAsking(false);
    return isLeaving;
  };

  useEffect(() => {
    if (!isRunning) answer(false);
  }, [isRunning, answer]);

  return { isOpen: isAsking && isRunning, ask, answer };
}

export function LeaveDialog({ isOpen, answer }: LeaveQuestion): ReactElement {
  const texts = useTexts(sessionTexts);
  return (
    <Dialog
      open={isOpen}
      title={texts.leaveTitle}
      closeLabel={texts.leaveCancel}
      onClose={() => answer(false)}
    >
      <p>{texts.leaveText}</p>
      <Button onClick={() => answer(true)}>{texts.leaveConfirm}</Button>
    </Dialog>
  );
}
