import { ScriptOnce } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { COOKIE } from "./preferences.ts";

/**
 * Runs before the body is read, so that the first frame has the look that the visitor chose. The page itself is the same for
 * everybody and may be kept in a cache. The text never changes, so a policy for scripts can allow it by its hash.
 */
const SCRIPT = `(() => {
  try {
    const stored = /(?:^|; )${COOKIE}=([^;]*)/.exec(document.cookie);
    const choice = stored ? JSON.parse(decodeURIComponent(stored[1])) : {};
    if (choice.v !== 1) return;
    const root = document.documentElement.dataset;
    if (choice.theme === "light" || choice.theme === "dark") root.theme = choice.theme;
    if (choice.motion === "reduced") root.motion = choice.motion;
    if (choice.sidebar === "collapsed") root.sidebar = choice.sidebar;
  } catch {}
})()`;

// [impl:app-shell/fr-003#1]
export function FirstFrame(): ReactElement {
  return <ScriptOnce>{SCRIPT}</ScriptOnce>;
}
