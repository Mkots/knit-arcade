import { SectionState } from "@knit-arcade/ui";
import type { ReactElement } from "react";

import { pageTexts } from "../texts/shell.ts";
import { Contact } from "./app-shell/contact.tsx";
import { addressIn } from "./language/languages.ts";
import { useLanguage, useTexts } from "./language/texts.ts";

/** Says nothing about the cause, because the error may contain details of the server. */
export function UnexpectedError(): ReactElement {
  const texts = useTexts(pageTexts);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{texts.unexpected}</h1>
      <SectionState mood="sad" text={texts.unexpectedReason}>
        {/* Loads the page again, because the application may be broken. */}
        <a
          href={addressIn(useLanguage(), "/")}
          className="inline-flex min-h-11 items-center underline"
        >
          {texts.back}
        </a>
        <Contact />
      </SectionState>
    </div>
  );
}
