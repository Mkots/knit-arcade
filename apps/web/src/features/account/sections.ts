import type { ComponentType } from "react";

import { SignOutSection } from "./sign-out-section.tsx";
import { texts } from "./texts.en.ts";

interface Section {
  readonly id: string;
  readonly title: string;
  /** Loads its own data and fails alone. */
  readonly Content: ComponentType;
}

/** The parts of the page of the account, in their order. Another feature adds a line before the last ones of this feature. */
export const SECTIONS: readonly Section[] = [
  { id: "sign-out", title: texts.signOut.title, Content: SignOutSection },
];
