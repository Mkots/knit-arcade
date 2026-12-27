import type { ReactElement } from "react";

import { shellTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";

export const CONTENT_ID = "content";

/** The first element of a page that takes the focus. It is only visible while it has it. */
// [impl:app-shell/fr-007#1]
export function SkipLink(): ReactElement {
  const texts = useTexts(shellTexts);
  return (
    <a
      href={`#${CONTENT_ID}`}
      className="bg-linen rounded-patch shadow-patch not-focus:sr-only focus:absolute focus:top-2 focus:left-2 focus:z-30 focus:flex focus:min-h-11 focus:items-center focus:px-6"
    >
      {texts.skip}
    </a>
  );
}
