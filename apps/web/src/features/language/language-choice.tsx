import { useHydrated, useLocation, useRouter } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { settingsTexts } from "../../texts/settings.ts";
import { shellTexts } from "../../texts/shell.ts";
import { changePreferences, usePreferences } from "../preferences/preferences.ts";
import { addressIn, type Language, LANGUAGE_NAMES, offeredLanguages } from "./languages.ts";
import { useLanguage, useTexts } from "./texts.ts";

function useOffered(): readonly Language[] {
  return offeredLanguages(useRouter().options.context.testPages);
}

/** The address decides about the language, so each one is a link to this page. */
export function LanguageChoice(): ReactElement | null {
  const texts = useTexts(settingsTexts);
  const current = useLanguage();
  const path = useLocation({ select: ({ pathname }) => pathname });
  const offered = useOffered();
  if (offered.length < 2) return null;
  return (
    <nav aria-label={texts.language} className="flex flex-col gap-2">
      <h2 className="text-xl font-bold">{texts.language}</h2>
      <ul>
        {offered.map((language) => (
          <li key={language}>
            <a
              href={addressIn(language, path)}
              lang={language}
              hrefLang={language}
              aria-current={language === current ? "true" : undefined}
              onClick={() => changePreferences({ language })}
              className="inline-flex min-h-11 min-w-11 items-center underline aria-[current=true]:font-bold"
            >
              {LANGUAGE_NAMES[language]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Offers this page in the language that the visitor chose before, and leaves the decision to them. */
export function OtherLanguage(): ReactElement | null {
  const { language: chosen } = usePreferences();
  const texts = useTexts(shellTexts);
  const current = useLanguage();
  const offered = useOffered();
  const { pathname, searchStr } = useLocation();
  // The server does not know the preferences.
  const isStarted = useHydrated();
  if (!isStarted || chosen === undefined || chosen === current || !offered.includes(chosen)) {
    return null;
  }
  return (
    <a
      href={addressIn(chosen, pathname) + searchStr}
      hrefLang={chosen}
      className="flex min-h-11 items-center px-4 underline lg:px-6"
    >
      {texts.otherLanguage(LANGUAGE_NAMES[chosen])}
    </a>
  );
}
