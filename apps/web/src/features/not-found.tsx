import { SectionState } from "@knit-arcade/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { pageTexts } from "../texts/shell.ts";
import { useTexts } from "./language/texts.ts";

export function NotFound(): ReactElement {
  const texts = useTexts(pageTexts);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{texts.notFound}</h1>
      <SectionState mood="sad" text={texts.notFoundReason}>
        <Link to="/" className="inline-flex min-h-11 items-center underline">
          {texts.back}
        </Link>
      </SectionState>
    </div>
  );
}
