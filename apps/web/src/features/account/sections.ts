import type { ComponentType } from "react";

import { signOutTexts } from "../../texts/account.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";
import { SignOutSection } from "./sign-out-section.tsx";

interface Section {
  readonly id: string;
  readonly describeTitle: (language: Language) => string;
  /** Loads its own data and fails alone. */
  readonly Content: ComponentType;
}

/** The parts of the page of the account, in their order. Another feature adds a line before the last ones of this feature. */
export const SECTIONS: readonly Section[] = [
  {
    id: "sign-out",
    describeTitle: (language) => textsIn(signOutTexts, language).title,
    Content: SignOutSection,
  },
];
