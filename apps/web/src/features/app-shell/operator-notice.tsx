import type { ReactElement } from "react";

import { siteTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import { useSite } from "./site.ts";

/** Stays until the operator removes it. It is a part of the page from the start, so nothing moves. */
// [impl:app-shell/fr-021#1]
export function OperatorNotice(): ReactElement | null {
  const texts = useTexts(siteTexts);
  const notice = useSite()?.notice ?? "";
  if (notice.trim() === "") return null;
  return (
    <section
      aria-label={texts.notice}
      className="border-seam bg-season-soft border-b px-4 py-3 wrap-anywhere lg:px-6"
    >
      <p className="max-w-[70ch]">{notice}</p>
    </section>
  );
}
