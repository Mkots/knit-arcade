import type { ReactElement } from "react";

import { siteTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import { useSite } from "./site.ts";

/** How to reach the operator, where a visitor may need it. Nothing without an address. */
export function Contact(): ReactElement | null {
  const texts = useTexts(siteTexts);
  const address = useSite()?.contactAddress ?? null;
  if (address === null) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 wrap-anywhere">
      {texts.contact}
      <a href={`mailto:${address}`} className="inline-flex min-h-11 items-center underline">
        {address}
      </a>
    </p>
  );
}
