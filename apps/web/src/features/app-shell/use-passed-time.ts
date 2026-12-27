import { useEffect, useState } from "react";

const TICK_MS = 1000;

/** Milliseconds since an answer of the platform with this time arrived, by the steady clock of the page. */
export function usePassedTime(now: string): number {
  const [passed, setPassed] = useState({ since: now, milliseconds: 0 });
  useEffect(() => {
    const answeredAt = performance.now();
    const timer = setInterval(() => {
      setPassed({ since: now, milliseconds: performance.now() - answeredAt });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [now]);
  // What passed since an older answer says nothing about this one.
  return passed.since === now ? passed.milliseconds : 0;
}
