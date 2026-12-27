import { shellTexts } from "../../texts/shell.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";

/** The head of a page with its name in front of the one of the arcade. */
export function describePage(
  language: Language,
  name: string,
): { readonly meta: { readonly title: string }[] } {
  return { meta: [{ title: textsIn(shellTexts, language).title(name) }] };
}
